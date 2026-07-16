import { describe, expect, it } from "vitest";
import { dedupeJobs, filterReason, jobMatches, scoreJob } from "../filter";
import type { FilterState, Job } from "../types";

function makeJob(overrides: Partial<Job> = {}): Job {
  return {
    id: "ashby:https://example.com/1",
    source: "ashby",
    company: "acme",
    title: "Frontend Engineer",
    url: "https://example.com/1",
    locations: ["Remote", "Ukraine"],
    remote: true,
    published: new Date().toISOString(),
    description: "React and TypeScript role",
    ...overrides,
  };
}

function makeFilters(overrides: Partial<FilterState> = {}): FilterState {
  return {
    keywords: "",
    regions: "",
    days: "",
    remoteOnly: false,
    searchDesc: false,
    ...overrides,
  };
}

describe("filterReason", () => {
  it("returns null (passes) when no filters are set", () => {
    expect(filterReason(makeJob(), makeFilters())).toBeNull();
  });

  it("filters out by keywords when title/description do not match", () => {
    const job = makeJob({ title: "Backend Engineer", description: "Go, Rust" });
    const filters = makeFilters({ keywords: "frontend, react" });
    expect(filterReason(job, filters)).toBe("ключові слова");
  });

  it("matches keywords found in description only when searchDesc is on", () => {
    const job = makeJob({ title: "Backend Engineer", description: "react heavy" });
    expect(filterReason(job, makeFilters({ keywords: "react" }))).toBe(
      "ключові слова",
    );
    expect(
      filterReason(job, makeFilters({ keywords: "react", searchDesc: true })),
    ).toBeNull();
  });

  it("filters out by remote-only when job is not remote and has no 'remote' location", () => {
    const job = makeJob({ remote: false, locations: ["Berlin"] });
    expect(filterReason(job, makeFilters({ remoteOnly: true }))).toBe(
      "лише remote",
    );
  });

  it("passes remote-only when locations mention remote even if remote flag is false", () => {
    const job = makeJob({ remote: false, locations: ["Remote - EU"] });
    expect(filterReason(job, makeFilters({ remoteOnly: true }))).toBeNull();
  });

  it("filters out by regions when no location matches (with expansion)", () => {
    const job = makeJob({ remote: false, locations: ["Tokyo"] });
    expect(filterReason(job, makeFilters({ regions: "Ukraine, Poland" }))).toBe(
      "локації",
    );
  });

  it("passes regions filter via nested expansion (europe -> ukraine -> kyiv)", () => {
    const job = makeJob({ remote: false, locations: ["Kyiv, Ukraine"] });
    expect(filterReason(job, makeFilters({ regions: "Europe" }))).toBeNull();
  });

  it("filters out by date when job has no published date", () => {
    const job = makeJob({ published: null });
    expect(filterReason(job, makeFilters({ days: "7" }))).toBe("дата");
  });

  it("filters out by date when job is older than the cutoff", () => {
    const old = new Date(Date.now() - 30 * 86400000).toISOString();
    const job = makeJob({ published: old });
    expect(filterReason(job, makeFilters({ days: "7" }))).toBe("дата");
  });

  it("passes date filter when job is within the cutoff", () => {
    const recent = new Date(Date.now() - 1 * 86400000).toISOString();
    const job = makeJob({ published: recent });
    expect(filterReason(job, makeFilters({ days: "7" }))).toBeNull();
  });

  it("filters out by salary when withSalary is set and job has no salary", () => {
    const job = makeJob({ salary: null });
    expect(filterReason(job, makeFilters({ withSalary: true }))).toBe("зарплата");
  });

  it("passes salary filter when job has a salary string", () => {
    const job = makeJob({ salary: "$100k-$130k" });
    expect(filterReason(job, makeFilters({ withSalary: true }))).toBeNull();
  });

  it("ignores salary filter when withSalary is falsy/undefined", () => {
    const job = makeJob({ salary: null });
    expect(filterReason(job, makeFilters())).toBeNull();
  });

  it("checks filters in order: keywords before remote before regions before date", () => {
    const job = makeJob({
      title: "Backend Engineer",
      description: "",
      remote: false,
      locations: ["Tokyo"],
      published: null,
    });
    const filters = makeFilters({
      keywords: "frontend",
      remoteOnly: true,
      regions: "Ukraine",
      days: "7",
    });
    expect(filterReason(job, filters)).toBe("ключові слова");
  });
});

describe("jobMatches", () => {
  it("is true iff filterReason is null", () => {
    expect(jobMatches(makeJob(), makeFilters())).toBe(true);
    expect(
      jobMatches(makeJob({ title: "Backend" }), makeFilters({ keywords: "frontend" })),
    ).toBe(false);
  });
});

describe("dedupeJobs", () => {
  it("merges jobs with same company+title (case-insensitive, trimmed)", () => {
    const jobs = [
      makeJob({ id: "1", company: "acme", title: "Frontend Engineer " }),
      makeJob({ id: "2", company: "acme", title: " frontend engineer" }),
    ];
    const result = dedupeJobs(jobs);
    expect(result).toHaveLength(1);
    expect(result[0].dupCount).toBe(2);
  });

  it("keeps distinct entries for different company or title", () => {
    const jobs = [
      makeJob({ id: "1", company: "acme", title: "Frontend Engineer" }),
      makeJob({ id: "2", company: "other", title: "Frontend Engineer" }),
      makeJob({ id: "3", company: "acme", title: "Backend Engineer" }),
    ];
    expect(dedupeJobs(jobs)).toHaveLength(3);
  });

  it("merges locations from duplicates without repeats", () => {
    const jobs = [
      makeJob({ id: "1", company: "acme", title: "FE", locations: ["Kyiv"] }),
      makeJob({ id: "2", company: "acme", title: "FE", locations: ["Kyiv", "Warsaw"] }),
    ];
    const [merged] = dedupeJobs(jobs);
    expect(merged.locations.sort()).toEqual(["Kyiv", "Warsaw"].sort());
  });

  it("keeps the freshest published date among duplicates", () => {
    const older = new Date("2024-01-01").toISOString();
    const newer = new Date("2024-06-01").toISOString();
    const jobs = [
      makeJob({ id: "1", company: "acme", title: "FE", published: older }),
      makeJob({ id: "2", company: "acme", title: "FE", published: newer }),
    ];
    const [merged] = dedupeJobs(jobs);
    expect(merged.published).toBe(newer);
  });

  it("OR's the remote flag across duplicates", () => {
    const jobs = [
      makeJob({ id: "1", company: "acme", title: "FE", remote: false }),
      makeJob({ id: "2", company: "acme", title: "FE", remote: true }),
    ];
    expect(dedupeJobs(jobs)[0].remote).toBe(true);
  });

  it("merges the same job posted on an ATS and a board despite slightly different company spelling", () => {
    const jobs = [
      makeJob({
        id: "1",
        source: "remotive",
        company: "Acme Inc.",
        title: "Senior Frontend Engineer",
        url: "https://remotive.com/job/1",
        locations: ["Remote"],
      }),
      makeJob({
        id: "2",
        source: "ashby",
        company: "acme",
        title: "Senior Frontend Engineer!",
        url: "https://jobs.ashbyhq.com/acme/1",
        locations: ["Ukraine"],
      }),
    ];
    const result = dedupeJobs(jobs);
    expect(result).toHaveLength(1);
    expect(result[0].source).toBe("ashby");
    expect(result[0].url).toBe("https://jobs.ashbyhq.com/acme/1");
    expect(result[0].locations.sort()).toEqual(["Remote", "Ukraine"].sort());
  });

  it("keeps entries from unrelated companies/titles apart in the cross-source pass", () => {
    const jobs = [
      makeJob({ id: "1", company: "Acme", title: "Frontend Engineer", url: "https://a.com/1" }),
      makeJob({ id: "2", company: "Beta", title: "Backend Engineer", url: "https://b.com/1" }),
    ];
    expect(dedupeJobs(jobs)).toHaveLength(2);
  });

  it("sums dupCount and keeps the first non-null salary across the merged group", () => {
    const jobs = [
      makeJob({
        id: "1",
        source: "remotive",
        company: "Acme",
        title: "Frontend Engineer",
        url: "https://remotive.com/job/1",
        salary: null,
      }),
      makeJob({
        id: "2",
        source: "ashby",
        company: "Acme Labs",
        title: "Frontend Engineer",
        url: "https://jobs.ashbyhq.com/acme/1",
        salary: "$100k-$130k",
      }),
    ];
    const [merged] = dedupeJobs(jobs);
    expect(merged.dupCount).toBe(2);
    expect(merged.salary).toBe("$100k-$130k");
  });
});

describe("scoreJob", () => {
  it("scores higher with a title keyword match than no match", () => {
    const filters = makeFilters({ keywords: "frontend" });
    const withMatch = makeJob({ title: "Frontend Engineer", locations: [], remote: false, published: null });
    const withoutMatch = makeJob({ title: "Backend Engineer", locations: [], remote: false, published: null });
    expect(scoreJob(withMatch, filters)).toBeGreaterThan(scoreJob(withoutMatch, filters));
  });

  it("scores higher for Ukraine/Poland locations than an unrelated location", () => {
    const filters = makeFilters();
    const ua = makeJob({ locations: ["Kyiv, Ukraine"], remote: false, published: null });
    const other = makeJob({ locations: ["Tokyo"], remote: false, published: null });
    expect(scoreJob(ua, filters)).toBeGreaterThan(scoreJob(other, filters));
  });

  it("scores remote jobs higher than non-remote, all else equal", () => {
    const filters = makeFilters();
    const remote = makeJob({ locations: [], remote: true, published: null });
    const onsite = makeJob({ locations: [], remote: false, published: null });
    expect(scoreJob(remote, filters)).toBeGreaterThan(scoreJob(onsite, filters));
  });

  it("scores more recent jobs higher (monotonic with recency)", () => {
    const filters = makeFilters();
    const fresh = makeJob({
      locations: [],
      remote: false,
      published: new Date(Date.now() - 1 * 86400000).toISOString(),
    });
    const medium = makeJob({
      locations: [],
      remote: false,
      published: new Date(Date.now() - 10 * 86400000).toISOString(),
    });
    const stale = makeJob({
      locations: [],
      remote: false,
      published: new Date(Date.now() - 60 * 86400000).toISOString(),
    });
    expect(scoreJob(fresh, filters)).toBeGreaterThan(scoreJob(medium, filters));
    expect(scoreJob(medium, filters)).toBeGreaterThan(scoreJob(stale, filters));
  });

  it("penalizes intern/director/vp/head-of titles", () => {
    const filters = makeFilters();
    const intern = makeJob({ title: "Frontend Internship", locations: [], remote: false, published: null });
    const senior = makeJob({ title: "Frontend Engineer", locations: [], remote: false, published: null });
    expect(scoreJob(intern, filters)).toBeLessThan(scoreJob(senior, filters));
  });
});
