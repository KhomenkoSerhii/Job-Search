import { describe, expect, it } from "vitest";
import type { DirectJob } from "../types";
import { filterJobs, startupIds } from "../filter";
const job = (over: Partial<DirectJob> & { id: string }): DirectJob => ({
  sourceId: "s", company: "Acme", title: "Frontend Engineer", url: "", applyUrl: "", description: "", locations: ["Lviv"], remote: "remote", published: null,
  firstSeen: "", lastSeen: "", updatedAt: "", isNew: false, closed: false, match: { kind: "match", score: 5, technologies: ["React"], evidence: [], reason: "" }, ...over,
});
const ids = (jobs: DirectJob[]) => jobs.map((j) => j.id);
describe("filterJobs", () => {
  const all = [job({ id: "a" }), job({ id: "b", closed: true }), job({ id: "c", match: { kind: "review", score: 1, technologies: [], evidence: [], reason: "" } }),
    job({ id: "d", isNew: true, remote: "office", title: "Backend" }), job({ id: "e", locations: ["New York, USA"] })];
  it("hides closed and review jobs by default", () => expect(ids(filterJobs(all, {}))).toEqual(["a", "d", "e"]));
  it("shows review jobs on request", () => expect(ids(filterJobs(all, { showReview: true }))).toContain("c"));
  it("applies new, remote and text filters", () => {
    expect(ids(filterJobs(all, { onlyNew: true }))).toEqual(["d"]);
    expect(ids(filterJobs(all, { onlyRemote: true }))).toEqual(["a", "e"]);
    expect(ids(filterJobs(all, { query: "REACT backend" }))).toEqual([]);
    expect(ids(filterJobs(all, { query: "backend" }))).toEqual(["d"]);
  });
  it("drops jobs located outside Ukraine/Europe", () => expect(ids(filterJobs(all, { uaEuOnly: true }))).toEqual(["a", "d"]));
  it("drops flagged jobs", () => expect(ids(filterJobs(all, { hideFlagged: true }))).toEqual(["a", "d"]));
});
it("startupIds picks only startup sources", () => expect([...startupIds([{ id: "a" }, { id: "b", group: "startups" }])]).toEqual(["b"]));
