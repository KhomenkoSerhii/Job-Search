import { describe, expect, it } from "vitest";
import {
  afterPart,
  buildDiagnosticQuery,
  buildQuery,
  countWords,
  effectiveDate,
  EU_GROUP,
  kwGroup,
  kwTerms,
  locPart,
  PLATFORMS,
} from "../google-query";

describe("kwTerms / kwGroup", () => {
  it("splits on OR (case-insensitive) and trims terms", () => {
    expect(kwTerms('"react developer" OR typescript OR "next.js"')).toEqual([
      '"react developer"',
      "typescript",
      '"next.js"',
    ]);
  });

  it("returns empty array for blank input", () => {
    expect(kwTerms("   ")).toEqual([]);
  });

  it("wraps terms in a parenthesized OR group", () => {
    expect(kwGroup("react OR typescript", false)).toBe("(react OR typescript)");
  });

  it("prefixes each term with intitle: when intitleOnly is set", () => {
    expect(kwGroup("react OR typescript", true)).toBe(
      "(intitle:react OR intitle:typescript)",
    );
  });

  it("returns empty string for blank keywords", () => {
    expect(kwGroup("", false)).toBe("");
  });
});

describe("locPart", () => {
  it("returns EU_GROUP when expandLoc is true", () => {
    expect(locPart(true, '"remote" (EU OR Europe)')).toBe(EU_GROUP);
  });

  it("returns the trimmed location field when expandLoc is false", () => {
    expect(locPart(false, '  "remote" (EU OR Europe)  ')).toBe(
      '"remote" (EU OR Europe)',
    );
  });
});

describe("afterPart", () => {
  it("returns empty string for an unrecognized/empty date code", () => {
    expect(afterPart("")).toBe("");
  });

  it("computes after:YYYY-MM-DD relative to a fixed 'now'", () => {
    const now = new Date("2026-07-16T00:00:00.000Z");
    expect(afterPart("qdr:d3", now)).toBe("after:2026-07-13");
    expect(afterPart("qdr:w", now)).toBe("after:2026-07-09");
  });
});

describe("effectiveDate", () => {
  it("keeps the chosen date when within the platform's max", () => {
    expect(effectiveDate("good", "qdr:w")).toEqual({
      date: "qdr:w",
      relaxed: false,
      chosen: "qdr:w",
    });
  });

  it("relaxes the date for weakly-indexed platforms when chosen is too strict", () => {
    expect(effectiveDate("bad", "qdr:d")).toEqual({
      date: "qdr:m",
      relaxed: true,
      chosen: "qdr:d",
    });
  });

  it("does not relax mid platforms for qdr:w (their own max)", () => {
    expect(effectiveDate("mid", "qdr:w")).toEqual({
      date: "qdr:w",
      relaxed: false,
      chosen: "qdr:w",
    });
  });
});

describe("buildQuery", () => {
  const now = new Date("2026-07-16T00:00:00.000Z");
  const baseOpts = {
    keywords: "react OR typescript",
    intitleOnly: false,
    expandLoc: false,
    location: '"remote"',
    exclude: "-intern -internship",
    dateCode: "qdr:d3",
    now,
  };

  it("uses a single site: for one site", () => {
    const q = buildQuery(["jobs.ashbyhq.com"], baseOpts);
    expect(q.startsWith("site:jobs.ashbyhq.com ")).toBe(true);
  });

  it("groups multiple sites with OR in parens", () => {
    const q = buildQuery(["jobs.ashbyhq.com", "jobs.lever.co"], baseOpts);
    expect(q).toContain("(site:jobs.ashbyhq.com OR site:jobs.lever.co)");
  });

  it("includes the keyword group, location, exclude words and after:", () => {
    const q = buildQuery(["jobs.ashbyhq.com"], baseOpts);
    expect(q).toContain("(react OR typescript)");
    expect(q).toContain('"remote"');
    expect(q).toContain("-intern -internship");
    expect(q).toContain("after:2026-07-13");
  });

  it("omits the date when noDate is set", () => {
    const q = buildQuery(["jobs.ashbyhq.com"], { ...baseOpts, noDate: true });
    expect(q).not.toContain("after:");
  });

  it("applies intitle: to keywords when requested", () => {
    const q = buildQuery(["jobs.ashbyhq.com"], { ...baseOpts, intitleOnly: true });
    expect(q).toContain("intitle:react");
  });
});

describe("query order", () => {
  it("puts the sites and the date first, so a long query loses the exclusions instead", () => {
    const q = buildQuery(["jobs.ashbyhq.com", "jobs.lever.co"], {
      keywords: "react OR typescript", intitleOnly: false, expandLoc: false, location: '"remote"',
      exclude: "-intern", dateCode: "qdr:d3", now: new Date("2026-07-16T00:00:00.000Z"),
    });
    expect(q).toBe('(site:jobs.ashbyhq.com OR site:jobs.lever.co) after:2026-07-13 (react OR typescript) "remote" -intern');
  });
});

describe("buildDiagnosticQuery", () => {
  it("uses the first quoted phrase from keywords when present", () => {
    expect(
      buildDiagnosticQuery(
        "jobs.ashbyhq.com",
        '"frontend engineer" OR "react developer"',
      ),
    ).toBe('site:jobs.ashbyhq.com "frontend engineer"');
  });

  it("falls back to the first word when there is no quoted phrase", () => {
    expect(buildDiagnosticQuery("jobs.lever.co", "typescript OR react")).toBe(
      "site:jobs.lever.co typescript",
    );
  });

  it("handles empty keywords", () => {
    expect(buildDiagnosticQuery("jobs.lever.co", "")).toBe("site:jobs.lever.co");
  });

  it("ORs several domains of one platform", () => {
    expect(
      buildDiagnosticQuery(["jobs.lever.co", "jobs.eu.lever.co"], "react"),
    ).toBe("(site:jobs.lever.co OR site:jobs.eu.lever.co) react");
  });
});

describe("countWords", () => {
  it("counts whitespace-separated tokens", () => {
    expect(countWords("a b c")).toBe(3);
  });

  it("ignores extra whitespace", () => {
    expect(countWords("  a   b  ")).toBe(2);
  });

  it("returns 0 for an empty string", () => {
    expect(countWords("")).toBe(0);
  });
});

describe("PLATFORMS", () => {
  it("has unique ids", () => {
    const ids = PLATFORMS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("has a non-empty list with required fields", () => {
    expect(PLATFORMS.length).toBeGreaterThan(0);
    for (const p of PLATFORMS) {
      expect(p.id).toBeTruthy();
      expect(p.name).toBeTruthy();
      expect(p.sites.length).toBeGreaterThan(0);
      for (const s of p.sites) expect(s).toBeTruthy();
      expect(["good", "mid", "bad"]).toContain(p.idx);
    }
  });
});
