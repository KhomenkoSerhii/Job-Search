import { describe, expect, it } from "vitest";
import { decodeCursor } from "../../direct/feed";
import { DEFAULT_INBOX_FILTER, type InboxFilter } from "../../direct/inbox";
import type { DirectMatch } from "../../direct/types";
import { demoInbox, demoJob, demoJobs, demoSnapshot, type DemoJob } from "../data";

const match = (kind: DirectMatch["kind"], score = 80): DirectMatch => ({ kind, score, technologies: [], evidence: [], reason: "" });
const job = (id: string, over: Partial<DemoJob> = {}): DemoJob => ({
  id, sourceId: "s", company: "Demo Co", title: `Job ${id}`, url: `https://example.com/${id}`, applyUrl: "",
  description: "", locations: ["Remote"], remote: "remote", published: null, postedAt: null,
  firstSeen: `2026-12-0${id.length}T10:00:00.000Z`, lastSeen: "", updatedAt: "", isNew: false, closed: false, viewed: false,
  match: match("match"), flags: [], role: "frontend", seniority: "senior", regions: [], openToUa: true, salary: null, stack: ["React"],
  startup: false, ...over,
});
const JOBS = [
  job("a", { firstSeen: "2026-12-04T10:00:00.000Z" }),
  job("b", { firstSeen: "2026-12-03T10:00:00.000Z", postedAt: "2026-12-04T12:00:00.000Z", startup: true }),
  job("c", { firstSeen: "2026-12-02T10:00:00.000Z", match: match("skip"), role: "backend" }),
  job("d", { firstSeen: "2026-12-01T10:00:00.000Z", viewed: true }),
  job("e", { firstSeen: "2026-12-05T10:00:00.000Z", openToUa: false, stack: ["AI-native", "TypeScript"] }),
  job("f", { firstSeen: "2026-12-05T11:00:00.000Z", closed: true }),
];
const f = (over: Partial<InboxFilter> = {}): InboxFilter => ({ ...DEFAULT_INBOX_FILTER, openToUa: false, sort: "found", ...over });
const ids = (filter: InboxFilter) => demoInbox(filter, null, JOBS).jobs.map((j) => j.id);

describe("demo inbox", () => {
  it("lists a segment newest first, never closed or (by default) viewed rows, with counts", () => {
    expect(ids(f())).toEqual(["e", "a", "b"]);
    expect(demoInbox(f(), null, JOBS).counts).toEqual({ matches: 3, engineering: 4, startups: 1 });
    expect(ids(f({ segment: "engineering" }))).toEqual(["e", "a", "b", "c"]);
    expect(ids(f({ segment: "startups" }))).toEqual(["b"]);
  });
  it("applies the filters", () => {
    expect(ids(f({ openToUa: true }))).toEqual(["a", "b"]);
    expect(ids(f({ aiNative: true }))).toEqual(["e"]);
    expect(ids(f({ show: "viewed" }))).toEqual(["d"]);
    expect(ids(f({ show: "all" }))).toEqual(["e", "a", "b", "d"]);
    expect(ids(f({ q: "typescript" }))).toEqual(["e"]);
  });
  it("sorts by publish date with the found date as fallback, and pages with a cursor", () => {
    expect(ids(f({ sort: "posted" }))).toEqual(["e", "b", "a"]);
    const page = demoInbox(f(), null, Array.from({ length: 60 }, (_, i) => job(`j${String(i).padStart(2, "0")}`, { firstSeen: "2026-12-01T10:00:00.000Z" })));
    expect(page.jobs).toHaveLength(50);
    const next = demoInbox(f(), decodeCursor(page.nextCursor!), Array.from({ length: 60 }, (_, i) => job(`j${String(i).padStart(2, "0")}`, { firstSeen: "2026-12-01T10:00:00.000Z" })));
    expect(next.jobs).toHaveLength(10);
    expect(new Set([...page.jobs, ...next.jobs].map((j) => j.id)).size).toBe(60);
  });
  it("finds one job by id or URL, and the snapshot has no real data", () => {
    expect(demoJob("b", JOBS)?.id).toBe("b");
    expect(demoJob("https://example.com/c", JOBS)?.id).toBe("c");
    expect(demoJob("zzz", JOBS)).toBeNull();
    const snap = demoSnapshot();
    expect(snap.candidate).toMatchObject({ name: "", email: "", phone: "" });
    expect(snap.applications).toEqual([]);
  });
});

describe("demo vacancies", () => {
  const now = new Date("2026-12-05T12:34:56.000Z");
  const demo = demoJobs(now);
  const real = (over: Partial<InboxFilter> = {}) => demoInbox({ ...DEFAULT_INBOX_FILTER, ...over }, null, demo);

  it("fill every segment with the default filter and show every kind of row", () => {
    const page = real();
    expect(page.counts.matches).toBeGreaterThanOrEqual(5);
    expect(page.counts.engineering).toBeGreaterThan(page.counts.matches);
    expect(page.counts.startups).toBeGreaterThanOrEqual(3);
    expect(page.jobs.every((j) => j.matchKind === "match" && (j.score ?? 0) >= 65)).toBe(true);
    expect(real({ includeReview: true }).jobs.some((j) => j.matchKind === "review")).toBe(true);
    expect(real({ segment: "startups", includeOther: true }).jobs.some((j) => j.matchKind === "skip")).toBe(true);
    expect(real({ show: "viewed" }).jobs).toHaveLength(1);
    expect(real({ aiNative: true }).jobs.map((j) => j.company)).toContain("Kestrelwave");
    expect(real({ salary: true }).jobs.length).toBeGreaterThan(0);
    // A US-only job and the location flag are hidden by the Ukraine/Europe filter, but exist.
    expect(real({ openToUa: false }).counts.matches).toBeGreaterThan(page.counts.matches);
  });

  it("quote their own descriptions as the match evidence and the flags", () => {
    for (const job of demo) {
      for (const quote of job.match.evidence) expect(job.description, job.id).toContain(quote);
      for (const flag of job.flags ?? []) if (flag.kind !== "location") expect(job.description, job.id).toContain(flag.evidence);
    }
    expect(new Set(demo.flatMap((j) => (j.flags ?? []).map((f) => f.kind)))).toEqual(new Set(["location", "gambling", "unpaid"]));
  });

  it("link only to example.com, use unique ids and dates before now that hold for 10 minutes", () => {
    expect(new Set(demo.map((j) => j.id)).size).toBe(demo.length);
    expect(demo.every((j) => j.url.startsWith("https://example.com/"))).toBe(true);
    expect(demo.every((j) => j.firstSeen < now.toISOString() && (j.postedAt ?? "") < j.firstSeen)).toBe(true);
    expect(demoJobs(new Date("2026-12-05T12:39:59.000Z"))).toEqual(demo);
  });

  it("give the Monitor sources for every job, startups, errors and a scan log, without descriptions", () => {
    const snap = demoSnapshot(now);
    const ids = new Set(snap.sources.map((s) => s.id));
    expect(demo.every((j) => ids.has(j.sourceId))).toBe(true);
    expect(snap.sources.every((s) => s.url.startsWith("https://example.com/"))).toBe(true);
    expect(snap.sources.filter((s) => s.group === "startups").length).toBeGreaterThan(0);
    expect(snap.sources.filter((s) => s.status === "error").length).toBeGreaterThan(0);
    expect(snap.ticks.length).toBeGreaterThan(0);
    expect(snap.jobs).toHaveLength(demo.length);
    expect(snap.jobs.some((j) => "description" in j)).toBe(false);
    expect(snap.lastScan! < now.toISOString()).toBe(true);
  });
});
