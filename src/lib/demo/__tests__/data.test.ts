import { describe, expect, it } from "vitest";
import { decodeCursor } from "../../direct/feed";
import { DEFAULT_INBOX_FILTER, type InboxFilter } from "../../direct/inbox";
import type { DirectMatch } from "../../direct/types";
import { demoInbox, demoJob, demoSnapshot, type DemoJob } from "../data";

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
