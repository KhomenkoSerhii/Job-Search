import { describe, expect, it } from "vitest";
import type { DirectJob, DirectState } from "../types";
import { jobDetails, monitorStatus, searchJobs } from "../mcp";

const job = (over: Partial<DirectJob> & { id: string }): DirectJob => ({
  sourceId: "s", company: "Acme", title: "Frontend Engineer", url: `https://jobs.example.com/${over.id}`, applyUrl: "",
  description: "React and TypeScript", locations: ["Lviv"], remote: "remote", published: null,
  firstSeen: "2026-11-01T00:00:00Z", lastSeen: "2026-11-06T00:00:00Z", updatedAt: "2026-11-06T00:00:00Z",
  isNew: false, closed: false, match: { kind: "match", score: 5, technologies: [], evidence: [], reason: "" },
  ...over,
});

const state = (jobs: DirectJob[]): DirectState => ({
  version: 1, totalCatalog: 2, jobs,
  sources: [
    { id: "s", name: "Acme", url: "https://acme.example", enabled: true, status: "ok", known: {} },
    { id: "t", name: "Beta", url: "https://beta.example", enabled: true, status: "error", known: {} },
  ],
  applications: [{ id: "a", jobId: "b", dispatch: false, status: "ready", createdAt: "", updatedAt: "2026-11-05T00:00:00Z", message: "Ready", answers: {} }],
  settings: { monitoring: true, autoApply: false, intervalMinutes: 10, dailyLimit: 10 },
  candidate: { name: "Private Person", email: "private@example.com", phone: "", linkedin: "", github: "", location: "", resumeName: "cv.pdf" },
  workerHeartbeat: "2026-11-06T11:58:00Z", lastScan: "2026-11-06T11:58:00Z",
});

describe("searchJobs", () => {
  const s = state([
    job({ id: "a", match:{ kind: "match", score: 3, technologies: [], evidence: [], reason: "" } }),
    job({ id: "b", title: "Senior React Developer", match: { kind: "match", score: 9, technologies: [], evidence: [], reason: "" } }),
    job({ id: "c", viewed: true }),
    job({ id: "d", closed: true }),
    job({ id: "e", match: { kind: "skip", score: 0, technologies: [], evidence: [], reason: "" } }),
    job({ id: "f", remote: "office", description: "Vue", match: { kind: "review", score: 1, technologies: [], evidence: [], reason: "" } }),
  ]);

  it("returns open unviewed non-skipped jobs, best score first", () => {
    expect(searchJobs(s, {}).jobs.map((j) => j.id)).toEqual(["b", "a", "f"]);
  });

  it("requires every query word and applies filters", () => {
    expect(searchJobs(s, { query: "senior REACT" }).jobs.map((j) => j.id)).toEqual(["b"]);
    expect(searchJobs(s, { remoteOnly: true, kind: "match" }).total).toBe(2);
    expect(searchJobs(s, { includeViewed: true, includeClosed: true }).total).toBe(5);
  });

  it("clamps the limit but reports the full total", () => {
    const r = searchJobs(s, { limit: 1 });
    expect(r.jobs).toHaveLength(1);
    expect(r.total).toBe(3);
  });

  it("lists red flags and can hide flagged jobs", () => {
    const flagged = state([job({ id: "g", description: "A sportsbook and casino product" }), job({ id: "h" })]);
    expect(searchJobs(flagged, {}).jobs.find((j) => j.id === "g")?.flags.map((f) => f.kind)).toEqual(["gambling"]);
    expect(searchJobs(flagged, { excludeFlagged: true }).jobs.map((j) => j.id)).toEqual(["h"]);
  });

  it("never exposes candidate details", () => {
    expect(JSON.stringify(searchJobs(s, {}))).not.toContain("private@example.com");
  });
});

describe("jobDetails", () => {
  it("includes the application status and returns null for unknown ids", () => {
    const s = state([job({ id: "b" })]);
    expect(jobDetails(s, "b")?.application).toEqual({ status: "ready", message: "Ready", updatedAt: "2026-11-05T00:00:00Z" });
    expect(jobDetails(s, "missing")).toBeNull();
  });
});

describe("monitorStatus", () => {
  it("summarises jobs, sources and worker liveness", () => {
    const s = state([job({ id: "a", isNew: true }), job({ id: "b", closed: true })]);
    const now = Date.parse("2026-11-06T12:00:00Z");
    expect(monitorStatus(s, now)).toMatchObject({
      jobs: { open: 1, matches: 1, new: 1, unviewed: 1 },
      sources: { enabled: 2, ok: 1, error: 1 },
      workerAlive: true,
      fullScan: null,
    });
    expect(monitorStatus(s, now + 600000).workerAlive).toBe(false);
  });
});

describe("searchJobs group filter", () => {
  const s = state([job({ id: "a" }), job({ id: "b", sourceId: "t" })]);
  s.sources[1].group = "startups";
  it("separates startups from the Ukrainian catalog", () => {
    expect(searchJobs(s, { group: "startups" }).jobs.map((j) => j.id)).toEqual(["b"]);
    expect(searchJobs(s, { group: "ua" }).jobs.map((j) => j.id)).toEqual(["a"]);
    expect(searchJobs(s, {}).total).toBe(2);
  });
});

describe("jobDetailsOf and ttlCache", () => {
  it("matches jobDetails for the same job and application", async () => {
    const { jobDetailsOf } = await import("../mcp");
    const s = state([job({ id: "b" })]);
    expect(jobDetailsOf(s.jobs[0], s.applications[0])).toEqual(jobDetails(s, "b"));
    expect(jobDetailsOf(s.jobs[0], null)?.application).toBeNull();
  });

  it("caches within the ttl, reloads after it or after clear", async () => {
    const { ttlCache } = await import("../mcp");
    let t = 0;
    let loads = 0;
    const cache = ttlCache(async () => ++loads, 60_000, () => t);
    expect(await cache.get()).toBe(1);
    t = 59_000;
    expect(await cache.get()).toBe(1);
    t = 60_000;
    expect(await cache.get()).toBe(2);
    cache.clear();
    expect(await cache.get()).toBe(3);
  });

  it("does not cache a failed load", async () => {
    const { ttlCache } = await import("../mcp");
    let calls = 0;
    const cache = ttlCache(async () => { if (++calls === 1) throw new Error("down"); return calls; }, 60_000);
    await expect(cache.get()).rejects.toThrow("down");
    await new Promise((r) => setTimeout(r, 0));
    expect(await cache.get()).toBe(2);
  });
});
