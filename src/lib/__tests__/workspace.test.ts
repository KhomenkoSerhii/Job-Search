import { describe, expect, it } from "vitest";
import type { Job } from "../types";
import { isUkrainianJob, belongsToWorkspace } from "../workspace";

function job(over: Partial<Job>): Job {
  return {
    id: "x",
    source: "greenhouse",
    company: "Acme",
    title: "Engineer",
    url: "https://x/1",
    locations: [],
    remote: false,
    published: null,
    description: "",
    ...over,
  };
}

describe("isUkrainianJob", () => {
  it("DOU source is always Ukrainian", () => {
    expect(isUkrainianJob(job({ source: "dou", locations: ["Remote"] }))).toBe(true);
  });

  it("matches UA locations in latin and cyrillic", () => {
    expect(isUkrainianJob(job({ source: "remotive", locations: ["Kyiv, Ukraine"] }))).toBe(true);
    expect(isUkrainianJob(job({ source: "remotive", locations: ["Львів"] }))).toBe(true);
  });

  it("matches UA mention in description/title", () => {
    expect(isUkrainianJob(job({ source: "remotive", description: "hire from Ukraine" }))).toBe(true);
  });

  it("is false for a generic remote board job with no UA signal", () => {
    expect(isUkrainianJob(job({ source: "remotive", locations: ["Remote, EU"] }))).toBe(false);
  });
});

describe("belongsToWorkspace", () => {
  it("company-ATS jobs belong to whichever workspace loaded them", () => {
    const j = job({ source: "greenhouse", company: "N-iX", locations: ["Poland"] });
    expect(belongsToWorkspace(j, "ua")).toBe(true);
    expect(belongsToWorkspace(j, "global")).toBe(true);
  });

  it("board jobs are partitioned by UA content", () => {
    const uaBoard = job({ source: "dou", locations: ["Remote"] });
    expect(belongsToWorkspace(uaBoard, "ua")).toBe(true);
    expect(belongsToWorkspace(uaBoard, "global")).toBe(false);

    const globalBoard = job({ source: "remotive", locations: ["Remote, US"] });
    expect(belongsToWorkspace(globalBoard, "ua")).toBe(false);
    expect(belongsToWorkspace(globalBoard, "global")).toBe(true);
  });
});
