import { describe, expect, it } from "vitest";
import { expandRegionTerm, REGION_SYNONYMS } from "../regions";

describe("expandRegionTerm", () => {
  it("returns just the term when there are no synonyms", () => {
    expect(expandRegionTerm("mars")).toEqual(["mars"]);
  });

  it("expands europe to its direct synonyms", () => {
    const expanded = expandRegionTerm("europe");
    expect(expanded).toContain("europe");
    expect(expanded).toContain("ukraine");
    expect(expanded).toContain("poland");
  });

  it("expands europe -> ukraine -> kyiv via one level of nesting", () => {
    const expanded = expandRegionTerm("europe");
    expect(expanded).toContain("kyiv");
    expect(expanded).toContain("lviv");
  });

  it("expands poland to its cities", () => {
    const expanded = expandRegionTerm("poland");
    expect(expanded).toContain("warsaw");
    expect(expanded).toContain("krakow");
  });

  it("expands remote to worldwide/global synonyms", () => {
    const expanded = expandRegionTerm("remote");
    expect(expanded).toEqual(
      expect.arrayContaining(["anywhere", "worldwide", "global"]),
    );
  });

  it("keeps REGION_SYNONYMS keys stable (ukraine, poland, europe, emea, remote)", () => {
    expect(Object.keys(REGION_SYNONYMS).sort()).toEqual(
      ["emea", "europe", "poland", "remote", "ukraine"].sort(),
    );
  });
});
