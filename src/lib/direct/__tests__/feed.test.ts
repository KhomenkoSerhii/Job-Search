import { describe, expect, it } from "vitest";
import { DEFAULT_FEED_FILTER, decodeCursor, encodeCursor, feedSearchParams, parseFeedQuery, type FeedFilter } from "../feed";

describe("feed query", () => {
  it("round-trips a filter through URL parameters", () => {
    const filter: FeedFilter = { q: "react", roles: ["frontend", "fullstack"], seniority: ["senior"], openToUa: true, salary: true, stack: ["React", "Node.js"] };
    const cursor = encodeCursor({ firstSeen: "2026-12-01T10:00:00.000Z", id: "abc" });
    const parsed = parseFeedQuery(feedSearchParams(filter, cursor));
    expect(parsed.filter).toEqual(filter);
    expect(parsed.cursor).toEqual({ firstSeen: "2026-12-01T10:00:00.000Z", id: "abc" });
  });
  it("uses defaults for an empty query", () => {
    expect(parseFeedQuery(new URLSearchParams())).toEqual({ filter: { ...DEFAULT_FEED_FILTER, openToUa: false }, cursor: null });
  });
  it("rejects unknown roles and broken cursors", () => {
    expect(() => parseFeedQuery(new URLSearchParams("role=designer"))).toThrow();
    expect(() => parseFeedQuery(new URLSearchParams("cursor=%%%"))).toThrow();
    expect(() => decodeCursor(Buffer.from('{"id":1}').toString("base64url"))).toThrow();
  });
  it("caps the text query", () => {
    expect(() => parseFeedQuery(new URLSearchParams(`q=${"x".repeat(201)}`))).toThrow();
  });
});
