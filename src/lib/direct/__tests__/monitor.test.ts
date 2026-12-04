import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Lane, ScanSource, SourceResultPayload, TickLogEntry } from "../types";

interface Fake {
  settings: { monitoring: boolean; autoApply: boolean; intervalMinutes: number; dailyLimit: number };
  fullScan: Partial<Record<Lane, { id: string; status: string; startedAt: string }>>;
  held: Set<Lane>;
  leases: Partial<Record<Lane, string>>;
  released: Lane[];
  dueOpts: ({ lane: Lane } & Record<string, unknown>)[];
  applied: SourceResultPayload[];
  logs: TickLogEntry[];
  applications: Set<string>;
  fullScanCalls: unknown[][];
  failWrite: boolean;
  sources: ScanSource[];
  laneThrows?: Lane;
  dueThrows?: boolean;
  oldCalls: { sourceId: string; ids: string[] }[];
  failFirstWrite?: boolean;
}
const mocks = vi.hoisted(() => ({
  fetch: (async () => null) as (...a: unknown[]) => Promise<unknown>,
  fake: null as unknown as Fake,
}));

vi.mock("../db", () => ({
  getSettings: async () => ({ settings: mocks.fake.settings }),
  getLane: async (lane: Lane) => mocks.fake.laneThrows === lane ? Promise.reject(new Error("lane down")) : ({ lane, leaseId: null, leaseUntil: null, fullScan: mocks.fake.fullScan[lane] ?? null }),
  claimLease: async (lane: Lane, id: string) => {
    if (mocks.fake.held.has(lane)) return false;
    mocks.fake.leases[lane] = id;
    return true;
  },
  releaseLease: async (lane: Lane, id: string) => {
    if (mocks.fake.leases[lane] === id) delete mocks.fake.leases[lane];
    mocks.fake.released.push(lane);
  },
  dueSources: async (lane: Lane, opts: { limit: number }) => {
    if (mocks.fake.dueThrows) throw new Error("due down");
    mocks.fake.dueOpts.push({ lane, ...opts });
    return mocks.fake.sources.filter((s: ScanSource) => (s.group === "startups" ? "startups" : "main") === lane).slice(0, opts.limit);
  },
  getSource: async (id: string) => mocks.fake.sources.find((s: ScanSource) => s.id === id) ?? null,
  oldJobs: async (sourceId: string, ids: string[] = []) => { mocks.fake.oldCalls.push({ sourceId, ids }); return []; },
  applicationJobIds: async (ids: string[]) => new Set(ids.filter((id) => mocks.fake.applications.has(id))),
  applySourceResult: async (p: SourceResultPayload) => {
    if (mocks.fake.failWrite) throw new Error("db down");
    if (mocks.fake.failFirstWrite) { mocks.fake.failFirstWrite = false; throw new Error("bad row"); }
    mocks.fake.applied.push(p);
  },
  logTick: async (e: TickLogEntry) => { mocks.fake.logs.push(e); },
  fullScan: async (...a: unknown[]) => { mocks.fake.fullScanCalls.push(a); },
  claimApplication: async () => "claimed",
}));
vi.mock("../sources", () => ({ fetchSource: (...a: unknown[]) => mocks.fetch(...a) }));

import { tick, scanSource, fullScanAction, claim, TICK } from "../monitor";

const raw = (n: number) => ({ title: "Frontend Engineer", url: `https://jobs.example.com/${n}`, applyUrl: `https://jobs.example.com/${n}/apply`, description: "Build React interfaces with TypeScript.", locations: ["Remote"], remote: "remote" as const, published: null });
const feed = (jobs = [raw(1)]) => ({ jobs, url: "https://example.com", ats: "lever:example", complete: true });
const src = (id: string, over: Partial<ScanSource> = {}): ScanSource => ({ id, name: id, url: "https://example.com", ats: "lever:example", enabled: true, status: "pending", known: {}, ...over });

function reset(sources: ScanSource[], over: Record<string, unknown> = {}) {
  mocks.fake = {
    settings: { monitoring: true, autoApply: true, intervalMinutes: 30, dailyLimit: 10 },
    fullScan: {}, held: new Set(), leases: {}, released: [], dueOpts: [], applied: [], logs: [], applications: new Set(),
    fullScanCalls: [], failWrite: false, sources, oldCalls: [], ...over,
  };
  mocks.fetch = async () => feed();
}
beforeEach(() => reset([]));

describe("tick", () => {
  it("skips a lane whose lease is held and still scans the other", async () => {
    reset([src("a"), src("b", { group: "startups" })], { held: new Set(["main"]) });
    const report = await tick();
    expect(report).toEqual([{ lane: "main", checked: 0, errors: 0, newJobs: 0, skipped: "lease" }, { lane: "startups", checked: 1, errors: 0, newJobs: 0 }]);
    expect(mocks.fake.logs.map((l: TickLogEntry) => l.lane)).toEqual(["startups"]);
    expect(mocks.fake.released).toEqual(["startups"]);
  });

  it("does nothing while monitoring is off unless forced or a full scan runs", async () => {
    reset([src("a")]);
    mocks.fake.settings.monitoring = false;
    const off = await tick();
    expect(off.every((r) => r.skipped === "off")).toBe(true);
    expect(mocks.fake.logs.map((l: TickLogEntry) => l.note)).toEqual(["off", "off"]);
    expect(mocks.fake.applied).toHaveLength(0);
    expect((await tick({ force: true }))[0].checked).toBe(1);
    mocks.fake.fullScan.main = { id: "f", status: "running", startedAt: "x" };
    mocks.fake.dueOpts.length = 0;
    const full = await tick();
    expect(full[0].checked).toBe(1);
    expect(mocks.fake.dueOpts.find((o) => o.lane === "main")).toMatchObject({ fullScan: true, limit: 40 });
    expect(mocks.fake.logs.find((l: TickLogEntry) => l.note === "full scan")?.lane).toBe("main");
  });

  it("leaves a running full scan alone when told to (Vercel ticks; GitHub runs it)", async () => {
    reset([src("a")]);
    mocks.fake.fullScan.main = { id: "f", status: "running", startedAt: "x" };
    const r = await tick({ fullScans: false });
    expect(r.find((x) => x.lane === "main")).toMatchObject({ checked: 0, skipped: "full-scan" });
    expect(mocks.fake.dueOpts.find((o) => o.lane === "main")).toBeUndefined();
    expect(mocks.fake.applied).toHaveLength(0);
    // The startup lane, with no full scan, is scanned as usual.
    expect(r.find((x) => x.lane === "startups")?.skipped).toBeUndefined();
  });

  it("stops starting sources after the time budget", async () => {
    // Six workers start at once, so the budget only gates sources beyond the first wave.
    reset(Array.from({ length: 12 }, (_, i) => src(String(i))));
    let t = 0;
    mocks.fetch = async () => { await Promise.resolve(); t += 81000; return feed(); };
    const [main] = await tick({ now: () => t });
    expect(main.checked).toBe(TICK.concurrency);
  });

  it("honours a custom time budget", async () => {
    reset(Array.from({ length: 12 }, (_, i) => src(String(i))));
    let t = 0;
    mocks.fetch = async () => { await Promise.resolve(); t += 11000; return feed(); };
    const [main] = await tick({ now: () => t, budgetMs: 10000, lanes: ["main"] });
    expect(main.checked).toBe(TICK.concurrency);
    reset(Array.from({ length: 12 }, (_, i) => src(String(i))));
    t = 0;
    const [full] = await tick({ now: () => t, lanes: ["main"] });
    expect(full.checked).toBe(12);
  });

  it("scans only the requested lanes and keeps owner ticks out of the log when monitoring is off", async () => {
    reset([src("a"), src("b", { group: "startups" })]);
    mocks.fake.settings.monitoring = false;
    const report = await tick({ source: "owner", lanes: ["startups"] });
    expect(report).toEqual([{ lane: "startups", checked: 0, errors: 0, newJobs: 0, skipped: "off" }]);
    expect(mocks.fake.logs).toHaveLength(0);
    expect(mocks.fake.dueOpts).toHaveLength(0);
  });

  it("looks up previous rows by the ids the feed produced", async () => {
    reset([src("a")]);
    await tick({ lanes: ["main"] });
    const { idFor } = await import("../ids");
    expect(mocks.fake.oldCalls).toEqual([{ sourceId: "a", ids: [idFor("https://jobs.example.com/1")] }]);
  });

  it("writes an error result when applying a source throws, so a full scan can finish", async () => {
    reset([src("a", { baseline: true, known: { k: "v" }, count: 3, fullScan: "pending" })], { failFirstWrite: true });
    mocks.fake.fullScan.main = { id: "f", status: "running", startedAt: "x" };
    const [main] = await tick({ lanes: ["main"] });
    expect(main).toMatchObject({ checked: 1, errors: 1 });
    expect(mocks.fake.applied).toHaveLength(1);
    const p = mocks.fake.applied[0];
    expect(p.source).toMatchObject({ id: "a", status: "error", error: "bad row", fullScan: "error", baseline: true, known: { k: "v" }, count: 3 });
    expect(p.source.nextCheck).toBeTruthy();
    expect([p.upsert, p.close, p.queue]).toEqual([[], [], []]);
  });

  it("limits concurrency to 6", async () => {
    reset(Array.from({ length: 12 }, (_, i) => src(String(i))));
    let inFlight = 0, peak = 0;
    const waiting: (() => void)[] = [];
    mocks.fetch = async () => {
      inFlight++; peak = Math.max(peak, inFlight);
      await new Promise<void>((r) => waiting.push(r));
      inFlight--;
      return feed();
    };
    const run = tick();
    await vi.waitFor(() => expect(waiting.length).toBe(6));
    expect(peak).toBe(TICK.concurrency);
    while (mocks.fake.applied.length < 12) { waiting.splice(0).forEach((r) => r()); await new Promise((r) => setTimeout(r, 0)); }
    const [main] = await run;
    expect(main.checked).toBe(12);
    expect(peak).toBe(6);
  });

  it("releases the lease and logs a tick even when a write fails", async () => {
    reset([src("a")], { failWrite: true });
    const [main] = await tick();
    expect(main).toMatchObject({ checked: 1, errors: 1, newJobs: 0 });
    expect(mocks.fake.released).toContain("main");
    expect(mocks.fake.logs.find((l: TickLogEntry) => l.lane === "main")).toMatchObject({ lane: "main", checked: 1, errors: 1, note: "" });
  });

  it("keeps the other lane's report when one lane throws before scanning", async () => {
    reset([src("a"), src("b", { group: "startups" })], { laneThrows: "main" });
    const report = await tick();
    expect(report[0]).toMatchObject({ lane: "main", checked: 0, errors: 1, newJobs: 0 });
    expect(report[1]).toMatchObject({ lane: "startups", checked: 1, errors: 0 });
  });

  it("releases the lease and logs the error when dueSources throws", async () => {
    reset([src("a")], { dueThrows: true });
    const [main] = await tick();
    expect(main.errors).toBe(1);
    expect(mocks.fake.released).toContain("main");
    const row = mocks.fake.logs.find((l: TickLogEntry) => l.lane === "main");
    expect(row?.errors).toBe(1);
    expect(row?.note).toContain("due down");
  });

  it("filters queued jobs through existing applications", async () => {
    const first = src("a", { baseline: true, known: { x: "y" } });
    reset([first]);
    mocks.fetch = async () => feed([raw(1), raw(2)]);
    const { idFor } = await import("../ids");
    mocks.fake.applications.add(idFor("https://jobs.example.com/1"));
    await tick();
    expect(mocks.fake.applied[0].queue).toEqual([idFor("https://jobs.example.com/2")]);
  });
});

describe("scanSource", () => {
  it("checks only the requested enabled source and keeps full-scan progress", async () => {
    reset([src("a", { fullScan: "pending" }), src("b")]);
    await scanSource("a");
    expect(mocks.fake.applied).toHaveLength(1);
    expect(mocks.fake.applied[0].source.id).toBe("a");
    expect(mocks.fake.applied[0].source.fullScan).toBe("pending");
    expect(mocks.fake.applied[0].queue).toEqual([]);
    expect(mocks.fake.released).toEqual(["main"]);
  });

  it("rejects invalid or disabled source IDs without fetching", async () => {
    reset([src("off", { enabled: false })]);
    const fetched = vi.fn(async () => feed());
    mocks.fetch = fetched;
    await expect(scanSource("")).rejects.toThrow("Невалідне джерело");
    await expect(scanSource(5 as unknown as string)).rejects.toThrow("Невалідне джерело");
    await expect(scanSource("nope")).rejects.toThrow("Джерело не знайдено");
    await expect(scanSource("off")).rejects.toThrow("Джерело призупинено");
    expect(fetched).not.toHaveBeenCalled();
  });

  it("reports a held scan lease for a manual check", async () => {
    reset([src("a")], { held: new Set(["main"]) });
    await expect(scanSource("a")).rejects.toThrow("Перевірка вже триває");
    expect(mocks.fake.applied).toHaveLength(0);
  });
});

describe("passthroughs", () => {
  it("forwards full scan actions and claim", async () => {
    reset([]);
    await fullScanAction("start");
    await fullScanAction("pause", "startups");
    expect(mocks.fake.fullScanCalls).toEqual([["main", "start"], ["startups", "pause"]]);
    expect(await claim()).toBe("claimed");
  });
});
