import { describe, expect, it } from "vitest";
import { encodeCursor } from "../feed";
import { inboxSearchParams, parseInboxQuery, type InboxFilter } from "../inbox";

describe("inbox query", () => {
  it("round-trips a filter through URL parameters", () => {
    const filter: InboxFilter = {
      segment: "startups", show: "viewed", includeReview: true, includeOther: true, remoteOnly: true, hideFlagged: true, aiNative: true,
      q: "react", roles: ["frontend"], seniority: ["senior"], openToUa: true, salary: true, stack: ["React"], sort: "found",
    };
    const cursor = encodeCursor({ firstSeen: "2026-12-01T10:00:00.000Z", id: "abc" });
    expect(parseInboxQuery(inboxSearchParams(filter, cursor))).toEqual({
      filter,
      cursor: { firstSeen: "2026-12-01T10:00:00.000Z", id: "abc" },
    });
  });
  it("defaults to unviewed matches with no filters", () => {
    expect(parseInboxQuery(new URLSearchParams())).toEqual({
      filter: {
        segment: "matches", show: "new", includeReview: false, includeOther: false, remoteOnly: false, hideFlagged: false, aiNative: false,
        q: "", roles: [], seniority: [], openToUa: false, salary: false, stack: [], sort: "posted",
      },
      cursor: null,
    });
  });
  it("rejects unknown segments, flags and broken cursors", () => {
    for (const query of ["segment=all", "show=hidden", "remoteOnly=yes", "role=designer", "sort=salary", "cursor=%%%", `q=${"x".repeat(201)}`]) {
      expect(() => parseInboxQuery(new URLSearchParams(query)), query).toThrow();
    }
  });
});
