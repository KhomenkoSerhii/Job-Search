import { describe, expect, it } from "vitest";
import { urlHash } from "../kv";

describe("urlHash", () => {
  it("is a stable 8-char hex string for the same input", () => {
    const h1 = urlHash("https://example.com/job/1");
    const h2 = urlHash("https://example.com/job/1");
    expect(h1).toBe(h2);
    expect(h1).toMatch(/^[0-9a-f]{8}$/);
  });

  it("produces different hashes for different inputs (no trivial collisions)", () => {
    const h1 = urlHash("https://example.com/job/1");
    const h2 = urlHash("https://example.com/job/2");
    expect(h1).not.toBe(h2);
  });

  it("handles empty string", () => {
    expect(urlHash("")).toMatch(/^[0-9a-f]{8}$/);
  });
});
