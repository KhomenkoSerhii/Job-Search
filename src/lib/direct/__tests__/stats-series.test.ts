import { describe, expect, it } from "vitest";
import { axisTop, checkSeries, dayLabel, dayRange, foundSeries, kindTotals, kyivToday, niceCeil } from "../stats-series";

describe("stats series", () => {
  it("takes today in Kyiv, not UTC", () => {
    expect(kyivToday(new Date("2026-12-12T22:30:00Z"))).toBe("2026-12-13");
    expect(kyivToday(new Date("2026-12-12T21:30:00Z"))).toBe("2026-12-12");
  });

  it("lists days oldest first, across a month end", () => {
    expect(dayRange("2026-12-02", 3)).toEqual(["2026-11-30", "2026-12-01", "2026-12-02"]);
  });

  it("labels days in Ukrainian", () => {
    expect(dayLabel("2026-12-13")).toMatch(/^13 гру/);
  });

  it("fills every day and sums found rows by kind, skipping days outside the window", () => {
    const days = ["2026-12-12", "2026-12-13"];
    const series = foundSeries([
      { day: "2026-12-13", kind: "dou", jobs: 4, matches: 1 },
      { day: "2026-12-13", kind: "startups", jobs: 6, matches: 2 },
      { day: "2026-11-01", kind: "ats", jobs: 99, matches: 9 },
    ], days);
    expect(series[0]).toEqual({ day: "2026-12-12", byKind: { startups: 0, dou: 0, ats: 0, sites: 0 }, jobs: 0, matches: 0 });
    expect(series[1]).toMatchObject({ jobs: 10, matches: 3, byKind: { dou: 4, startups: 6 } });
    expect(foundSeries(undefined, days)).toHaveLength(2);
  });

  it("totals per kind inside the window", () => {
    const totals = kindTotals([
      { day: "2026-12-13", kind: "ats", jobs: 5, matches: 2 },
      { day: "2026-12-12", kind: "ats", jobs: 1, matches: 0 },
      { day: "2026-10-01", kind: "ats", jobs: 50, matches: 9 },
    ], ["2026-12-12", "2026-12-13"]);
    expect(totals.find((t) => t.kind === "ats")).toEqual({ kind: "ats", jobs: 6, matches: 2 });
    expect(totals.map((t) => t.kind)).toEqual(["startups", "dou", "ats", "sites"]);
  });

  it("sums checks per lane and day", () => {
    const series = checkSeries([
      { day: "2026-12-13", lane: "main", ticks: 2, checked: 40, errors: 3, newJobs: 0, durationMs: 1 },
      { day: "2026-12-13", lane: "startups", ticks: 1, checked: 10, errors: 1, newJobs: 0, durationMs: 1 },
    ], ["2026-12-13"]);
    expect(series).toEqual([{ day: "2026-12-13", main: 40, startups: 10, errors: 4, ticks: 3 }]);
  });

  it("rounds the axis to 1, 2 or 5 steps", () => {
    expect(niceCeil(0)).toBe(1);
    expect(niceCeil(7)).toBe(10);
    expect(niceCeil(137)).toBe(200);
    expect(niceCeil(1500)).toBe(2000);
  });

  it("cuts off a day far above the rest, but not an ordinary peak", () => {
    const days = [3, 1, 2, 8, 7, 674, 1833, 18, 4, 40, 19, 74, 49, 137, 9, 2];
    expect(axisTop(days)).toBe(200);
    expect(axisTop([10, 12, 30, 8, 9])).toBe(50);
    expect(axisTop([0, 0, 2000])).toBe(2000);
    expect(axisTop([])).toBe(1);
  });
});
