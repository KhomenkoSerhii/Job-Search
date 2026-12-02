import { describe, expect, it } from "vitest";
import { decodeCursor, encodeCursor } from "../feed";

describe("list cursor", () => {
  it("round-trips", () => {
    const cursor = { firstSeen: "2026-12-01T10:00:00.000Z", id: "abc", postedAt: "2026-11-01T00:00:00+00:00" };
    expect(decodeCursor(encodeCursor(cursor))).toEqual(cursor);
  });
  it("rejects broken cursors", () => {
    expect(() => decodeCursor("%%%")).toThrow();
    expect(() => decodeCursor(Buffer.from('{"id":1}').toString("base64url"))).toThrow();
  });
});
