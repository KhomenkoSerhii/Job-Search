import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

// In-memory fake KV — mimics Redis INCR/EXPIRE semantics closely enough to
// exercise checkRateLimit's real logic (day isolation comes from the date
// baked into the key itself, so we manipulate the system clock for that).
const kvStore = new Map<string, number>();

vi.mock("../kv", () => ({
  KV_PREFIX: "jss:",
  kvEnabled: () => true,
  kvCmd: vi.fn(async (cmd: (string | number)[]) => {
    const [op, key] = cmd;
    if (op === "INCR") {
      const cur = (kvStore.get(key as string) ?? 0) + 1;
      kvStore.set(key as string, cur);
      return cur;
    }
    if (op === "EXPIRE") {
      return 1;
    }
    return null;
  }),
}));

const { checkRateLimit } = await import("../ratelimit");

function req(uid?: string): Request {
  const headers: Record<string, string> = {};
  if (uid) headers["x-user-id"] = uid;
  return new Request("http://localhost/api/ai-score", { headers });
}

describe("checkRateLimit", () => {
  beforeEach(() => {
    kvStore.clear();
    process.env.AI_RATE_LIMIT = "3";
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-07-17T12:00:00Z"));
  });

  afterEach(() => {
    vi.useRealTimers();
    delete process.env.AI_RATE_LIMIT;
  });

  it("allows requests under the limit", async () => {
    const r1 = await checkRateLimit(req("test-uid-12345678"), "ai-score");
    expect(r1.ok).toBe(true);
    expect(r1.remaining).toBe(2);

    const r2 = await checkRateLimit(req("test-uid-12345678"), "ai-score");
    expect(r2.ok).toBe(true);
    expect(r2.remaining).toBe(1);
  });

  it("blocks requests once the daily limit is exceeded", async () => {
    const uid = "test-uid-87654321";
    await checkRateLimit(req(uid), "ai-score"); // 1
    await checkRateLimit(req(uid), "ai-score"); // 2
    await checkRateLimit(req(uid), "ai-score"); // 3 — at limit, still ok
    const over = await checkRateLimit(req(uid), "ai-score"); // 4 — over
    expect(over.ok).toBe(false);
    expect(over.remaining).toBe(0);
  });

  it("isolates buckets from each other for the same identity", async () => {
    const uid = "test-uid-bucket01";
    await checkRateLimit(req(uid), "ai-score");
    await checkRateLimit(req(uid), "ai-score");
    await checkRateLimit(req(uid), "ai-score");
    // cover-letter bucket is independent — still under its own limit
    const other = await checkRateLimit(req(uid), "cover-letter");
    expect(other.ok).toBe(true);
    expect(other.remaining).toBe(2);
  });

  it("isolates counters by day — a new day resets the count", async () => {
    const uid = "test-uid-dayiso01";
    await checkRateLimit(req(uid), "ai-score");
    await checkRateLimit(req(uid), "ai-score");
    await checkRateLimit(req(uid), "ai-score"); // 3rd — at limit
    let r = await checkRateLimit(req(uid), "ai-score"); // 4th — over
    expect(r.ok).toBe(false);

    // advance to the next day
    vi.setSystemTime(new Date("2026-07-18T12:00:00Z"));
    r = await checkRateLimit(req(uid), "ai-score");
    expect(r.ok).toBe(true);
    expect(r.remaining).toBe(2);
  });

  it("falls back to IP identity when uid is absent", async () => {
    const r = new Request("http://localhost/api/ai-score", {
      headers: { "x-forwarded-for": "1.2.3.4, 5.6.7.8" },
    });
    const result = await checkRateLimit(r, "ai-score");
    expect(result.ok).toBe(true);
  });
});
