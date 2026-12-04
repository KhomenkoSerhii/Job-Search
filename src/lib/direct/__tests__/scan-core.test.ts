import { describe, it, expect } from "vitest";
import { jobIdsOf, applyResult, nextCheckFor, errorNextCheck, sortSnapshotJobs, HTML_RECHECK_MINUTES, FEED_DESCRIPTION_MAX, QUIET_FACTOR } from "../scan-core";
import { idFor } from "../ids";
import type { ScanSource, DirectState } from "../types";
const NOW = Date.parse("2026-11-12T10:00:00Z");
const settings: DirectState["settings"] = { monitoring: true, autoApply: true, intervalMinutes: 30, dailyLimit: 10 };
const raw = { title: "Frontend Engineer", url: "https://jobs.example.com/1", applyUrl: "https://jobs.example.com/1/apply", description: "Build React interfaces with TypeScript.", locations: ["Remote"], remote: "remote" as "remote" | "office", published: null };
const source = (over: Partial<ScanSource> = {}): ScanSource => ({ id: "s", name: "Example", url: "https://example.com", ats: "lever:example", enabled: true, status: "pending", known: {}, ...over });
const ok = (jobs = [raw], complete = true) => ({ status: "fulfilled" as const, value: { jobs, url: "https://example.com", ats: "lever:example", complete } });
const base = { lane: "main" as const, old: [], settings, fullScanRunning: false, queueApplications: true, hasApplication: () => false, now: NOW, manual: false };

describe("cross-source jobs", () => {
  const id = idFor("https://jobs.example.com/1");
  const other = { id, sourceId: "other", firstSeen: "2026-11-01T00:00:00Z", updatedAt: "2026-11-01T00:00:00Z", isNew: true, viewed: true };
  it("jobIdsOf returns canonical ids", () => {
    expect(jobIdsOf([raw])).toEqual([id]);
  });
  it("finds previous marks on another source's row, never treats it as fresh, and closes only own jobs", () => {
    const own = { ...other, id: "own-gone", sourceId: "s" };
    const r = applyResult({ ...base, source: source({ baseline: true, known: { x: "y" } }), old: [other, own], result: ok() });
    expect(r.payload.queue).toEqual([]);
    expect(r.newJobs).toBe(0);
    expect(r.payload.upsert[0]).toMatchObject({ id, isNew: true, viewed: true, firstSeen: other.firstSeen });
    expect(r.payload.close).toEqual(["own-gone"]);
  });
});

describe("applyResult", () => {
  it("baselines without queueing on the first pass", () => {
    const { payload } = applyResult({ ...base, source: source(), result: ok() });
    expect(payload.upsert[0].isNew).toBe(false);
    expect(payload.queue).toEqual([]);
    expect(payload.source.baseline).toBe(true);
  });
  it("queues a new match after baseline, once", () => {
    const first = applyResult({ ...base, source: source(), result: ok() }).payload;
    const second = applyResult({ ...base, source: source({ baseline: true, known: first.source.known }), old: first.upsert,
      result: ok([raw, { ...raw, url: "https://jobs.example.com/2" }]) });
    expect(second.payload.queue).toEqual([idFor("https://jobs.example.com/2")]);
    expect(second.newJobs).toBe(1);
    const third = applyResult({ ...base, source: source({ baseline: true, known: second.payload.source.known }), old: second.payload.upsert,
      result: ok([raw, { ...raw, url: "https://jobs.example.com/2" }]), hasApplication: () => true });
    expect(third.payload.queue).toEqual([]);
  });
  it("dedupes repeated ids within one result", () => {
    const first = applyResult({ ...base, source: source(), result: ok() }).payload;
    const dup = { ...raw, url: "https://jobs.example.com/2" };
    const r = applyResult({ ...base, source: source({ baseline: true, known: first.source.known }), old: first.upsert, result: ok([raw, dup, dup]) });
    expect(r.payload.upsert.map((j) => j.id).sort()).toEqual([idFor(raw.url), idFor(dup.url)].sort());
    expect(r.newJobs).toBe(1);
    expect(r.payload.queue).toEqual([idFor(dup.url)]);
  });
  it("stores location flags computed from the full description", () => {
    const us = { ...raw, url: "https://jobs.example.com/us", description: "Build React apps. Must be based in the US." };
    const { payload } = applyResult({ ...base, source: source(), result: ok([us]) });
    expect(payload.upsert[0].flags?.some((f) => f.kind === "location")).toBe(true);
  });
  it("keeps viewed marks", () => {
    const first = applyResult({ ...base, source: source(), result: ok() }).payload;
    const again = applyResult({ ...base, source: source({ baseline: true, known: first.source.known }), old: [{ ...first.upsert[0], viewed: true }], result: ok() });
    expect(again.payload.upsert[0].viewed).toBe(true);
  });
  it("does not close jobs when the source fails and backs off an hour", () => {
    const r = applyResult({ ...base, source: source({ baseline: true, known: { a: "x" } }), result: { status: "rejected", reason: new Error("HTTP 503") } });
    expect(r.payload.close).toEqual([]);
    expect(r.payload.source.status).toBe("error");
    expect(r.payload.source.known).toEqual({ a: "x" });
    expect(Date.parse(r.payload.source.nextCheck!) - NOW).toBe(3600000);
  });
  it("backs off missing parsers for a day", () => {
    expect(Date.parse(errorNextCheck("Немає парсера для цього сайту", NOW)) - NOW).toBeGreaterThanOrEqual(86400000 - 1);
  });
  it("closes jobs only on a complete snapshot", () => {
    const first = applyResult({ ...base, source: source(), result: ok() }).payload;
    const partial = applyResult({ ...base, source: source({ baseline: true, known: first.source.known }), old: first.upsert, result: ok([], false) });
    expect(partial.payload.close).toEqual([]);
    const complete = applyResult({ ...base, source: source({ baseline: true, known: first.source.known }), old: first.upsert, result: ok([], true) });
    expect(complete.payload.close).toEqual([first.upsert[0].id]);
  });
  it("marks full-scan progress and never queues during a full scan", () => {
    const first = applyResult({ ...base, source: source(), result: ok() }).payload;
    const r = applyResult({ ...base, fullScanRunning: true, source: source({ baseline: true, known: first.source.known }), old: first.upsert,
      result: ok([raw, { ...raw, url: "https://jobs.example.com/3" }]) });
    expect(r.payload.source.fullScan).toBe("ok");
    expect(r.payload.queue).toEqual([]);
  });
  it("records skipped for a disabled source during a full scan", () => {
    const r = applyResult({ ...base, fullScanRunning: true, source: source(), result: { status: "fulfilled", value: null } });
    expect(r.payload.source.fullScan).toBe("skipped");
    expect(r.payload.upsert).toEqual([]);
  });
  it("manual checks do not touch lastScan", () => {
    expect(applyResult({ ...base, manual: true, source: source(), result: ok() }).payload.lastScan).toBeNull();
  });
});
describe("nextCheckFor", () => {
  it("uses the interval for ATS, 12 h for HTML, 60 min for startups, and a longer source request", () => {
    expect(Date.parse(nextCheckFor({ ats: "lever:x" }, 30, undefined, NOW)) - NOW).toBe(30 * 60000);
    expect(Date.parse(nextCheckFor({}, 30, undefined, NOW)) - NOW).toBe(HTML_RECHECK_MINUTES * 60000);
    expect(Date.parse(nextCheckFor({ ats: "ashby:x", group: "startups" }, 30, undefined, NOW)) - NOW).toBe(60 * 60000);
    expect(Date.parse(nextCheckFor({ ats: "lever:x" }, 30, 360, NOW)) - NOW).toBe(360 * 60000);
    // Startups keep their own pace whatever the interval is.
    expect(Date.parse(nextCheckFor({ ats: "ashby:x", group: "startups" }, 120, undefined, NOW)) - NOW).toBe(60 * 60000);
    expect(Date.parse(nextCheckFor({ ats: "ashby:x", group: "startups" }, 10, undefined, NOW)) - NOW).toBe(60 * 60000);
  });
  it("rechecks quiet sources QUIET_FACTOR times less often", () => {
    expect(Date.parse(nextCheckFor({ ats: "lever:x" }, 30, undefined, NOW, true)) - NOW).toBe(30 * QUIET_FACTOR * 60000);
    expect(Date.parse(nextCheckFor({}, 30, undefined, NOW, true)) - NOW).toBe(HTML_RECHECK_MINUTES * QUIET_FACTOR * 60000);
    expect(Date.parse(nextCheckFor({ ats: "ashby:x", group: "startups" }, 30, undefined, NOW, true)) - NOW).toBe(60 * QUIET_FACTOR * 60000);
    // A longer recheck requested by the source (DOU: 6 h) still wins when it is longer.
    expect(Date.parse(nextCheckFor({ ats: "lever:x" }, 30, 360, NOW, true)) - NOW).toBe(360 * 60000);
  });
});

describe("quiet sources in applyResult", () => {
  const due = (r: ReturnType<typeof applyResult>) => Date.parse(r.payload.source.nextCheck!) - NOW;
  it("a pass that keeps a React match is not quiet", () => {
    expect(due(applyResult({ ...base, source: source(), result: ok() }))).toBe(30 * 60000);
  });
  it("a pass that keeps only a Feed row is not quiet", () => {
    const backend = { ...raw, title: "Backend Engineer", url: "https://jobs.example.com/q1", description: "Go services." };
    expect(due(applyResult({ ...base, source: source(), result: ok([backend]) }))).toBe(30 * 60000);
  });
  it("a pass with nothing kept is quiet", () => {
    const designer = { ...raw, title: "Product Designer", url: "https://jobs.example.com/q2", description: "Figma." };
    expect(due(applyResult({ ...base, source: source(), result: ok([designer]) }))).toBe(30 * QUIET_FACTOR * 60000);
    expect(due(applyResult({ ...base, source: source(), result: ok([]) }))).toBe(30 * QUIET_FACTOR * 60000);
  });
});
describe("sortSnapshotJobs", () => {
  it("puts viewed last, then new, remote and score", () => {
    const j = (id: string, o: object) => ({ id, viewed: false, isNew: false, remote: "office", match: { score: 1 }, ...o }) as never;
    expect(sortSnapshotJobs([j("v", { viewed: true, isNew: true }), j("s", { match: { score: 5 } }), j("n", { isNew: true }), j("r", { remote: "remote" })]).map((x: { id: string }) => x.id))
      .toEqual(["n", "r", "s", "v"]);
  });
});

describe("feed rows", () => {
  const backend = { ...raw, title: "Senior Backend Engineer", url: "https://jobs.example.com/b", description: "Go and PostgreSQL services. ".repeat(500), remote: "remote" as const };
  it("stores a remote engineering job that is not a React match, with its class and a capped description", () => {
    const { payload, newJobs } = applyResult({ ...base, source: source(), result: ok([backend]) });
    const row = payload.upsert.find((j) => j.url === backend.url)!;
    expect(row.match.kind).toBe("skip");
    expect(row.role).toBe("backend");
    expect(row.seniority).toBe("senior");
    expect(row.description.length).toBe(FEED_DESCRIPTION_MAX);
    expect(newJobs).toBe(0);
    expect(payload.queue).toEqual([]);
  });
  it("on a baselined source a feed row is not new, not counted and not queued", () => {
    const { payload, newJobs } = applyResult({ ...base, source: source({ baseline: true, known: { x: "y" } }), result: ok([backend]) });
    const row = payload.upsert.find((j) => j.url === backend.url)!;
    expect(row.match.kind).toBe("skip");
    expect(row.isNew).toBe(false);
    expect(newJobs).toBe(0);
    expect(payload.queue).toEqual([]);
  });
  it("a stored feed row that later becomes a match keeps isNew false", () => {
    const id = idFor(raw.url);
    const prev = { id, sourceId: "s", firstSeen: "2026-11-01T00:00:00Z", updatedAt: "2026-11-01T00:00:00Z", isNew: false, viewed: false };
    const r = applyResult({ ...base, source: source({ baseline: true, known: { [id]: "old" } }), old: [prev], result: ok() });
    expect(r.payload.upsert[0].match.kind).toBe("match");
    expect(r.payload.upsert[0].isNew).toBe(false);
    expect(r.newJobs).toBe(0);
    expect(r.payload.queue).toEqual([]);
  });
  it("drops office jobs and non-engineering roles as before", () => {
    const office = { ...backend, url: "https://jobs.example.com/o", remote: "office" as const };
    const manager = { ...backend, url: "https://jobs.example.com/m", title: "Engineering Manager" };
    const { payload } = applyResult({ ...base, source: source(), result: ok([office, manager]) });
    expect(payload.upsert).toEqual([]);
  });
  it("classifies React matches too and keeps their full description", () => {
    const long = { ...raw, description: "Build React interfaces with TypeScript. ".repeat(400) };
    const { payload } = applyResult({ ...base, source: source(), result: ok([long]) });
    expect(payload.upsert[0].match.kind).toBe("match");
    expect(payload.upsert[0].role).toBe("frontend");
    expect(payload.upsert[0].description.length).toBe(long.description.length);
  });
});

describe("unchanged jobs", () => {
  type Raw = { title: string; url: string; applyUrl: string; description: string; locations: string[]; remote: "remote" | "office"; published: null };
  const office: Raw = { title: "Office Manager", url: "https://jobs.example.com/om", applyUrl: "", description: "Run the office.", locations: ["Kyiv"], remote: "office", published: null };
  const react: Raw = { title: "Frontend Engineer", url: "https://jobs.example.com/fe", applyUrl: "", description: "Build React apps.", locations: ["Remote"], remote: "remote", published: null };
  const run = (known: Record<string, string>, jobs: Raw[], old: Parameters<typeof applyResult>[0]["old"] = []) =>
    applyResult({ ...base, source: source({ baseline: true, known }), old, result: ok(jobs) }).payload;

  it("a job skipped last time with the same content is skipped again and stays known", () => {
    const first = run({}, [office, react]);
    const second = run(first.source.known, [office, react], first.upsert);
    expect(second.upsert.map((j) => j.url)).toEqual([react.url]);
    expect(second.source.known).toEqual(first.source.known);
  });
  it("a changed job is evaluated again", () => {
    const first = run({}, [office]);
    const changed: Raw = { ...office, title: "Frontend Engineer", description: "Build React apps.", remote: "remote" };
    expect(run(first.source.known, [changed]).upsert.map((j) => j.match.kind)).toEqual(["match"]);
  });
  it("a change of work arrangement or location counts as a change", () => {
    const first = run({}, [office]);
    expect(run(first.source.known, [{ ...office, remote: "remote" }]).source.known).not.toEqual(first.source.known);
    expect(run(first.source.known, [{ ...office, locations: ["Lviv"] }]).source.known).not.toEqual(first.source.known);
  });
  it("fingerprints from before RULES_VERSION do not match, so every job is evaluated once more", () => {
    const id = jobIdsOf([react])[0];
    expect(run({ [id]: idFor(react.title + react.description) }, [react]).upsert.map((j) => j.match.kind)).toEqual(["match"]);
  });
});

