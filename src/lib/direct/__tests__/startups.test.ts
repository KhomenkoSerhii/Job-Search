import { describe, expect, it } from "vitest";
describe("refreshStatus", () => {
  it("classifies refresh records", async () => {
    const { refreshStatus } = await import("../startups-refresh"), now = Date.parse("2026-01-01T01:00:00Z");
    expect(refreshStatus(undefined, now)).toBe("idle");
    expect(refreshStatus({ status: "running", startedAt: "2026-01-01T00:30:00Z" }, now)).toBe("running");
    expect(refreshStatus({ status: "running", startedAt: "2026-01-01T00:10:00Z" }, now)).toBe("stale");
    expect(refreshStatus({ status: "running", startedAt: "bad" }, now)).toBe("stale");
    expect(refreshStatus({ status: "done", startedAt: "x" }, now)).toBe("done");
    expect(refreshStatus({ status: "error", startedAt: "x" }, now)).toBe("error");
  });
});
