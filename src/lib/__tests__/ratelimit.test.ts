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

// Identity is the client IP, so tests vary the IP. `uid` is still accepted so
// the bypass regression test can prove a changing x-user-id changes nothing.
function req(ip = "1.2.3.4", uid?: string): Request {
  const headers: Record<string, string> = { "x-real-ip": ip };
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
    const r1 = await checkRateLimit(req(), "ai-score");
    expect(r1.ok).toBe(true);
    expect(r1.remaining).toBe(2);

    const r2 = await checkRateLimit(req(), "ai-score");
    expect(r2.ok).toBe(true);
    expect(r2.remaining).toBe(1);
  });

  it("blocks requests once the daily limit is exceeded", async () => {
    await checkRateLimit(req(), "ai-score"); // 1
    await checkRateLimit(req(), "ai-score"); // 2
    await checkRateLimit(req(), "ai-score"); // 3 — at limit, still ok
    const over = await checkRateLimit(req(), "ai-score"); // 4 — over
    expect(over.ok).toBe(false);
    expect(over.remaining).toBe(0);
  });

  it("isolates buckets from each other for the same identity", async () => {
    await checkRateLimit(req(), "ai-score");
    await checkRateLimit(req(), "ai-score");
    await checkRateLimit(req(), "ai-score");
    // cover-letter bucket is independent — still under its own limit
    const other = await checkRateLimit(req(), "cover-letter");
    expect(other.ok).toBe(true);
    expect(other.remaining).toBe(2);
  });

  it("isolates counters by day — a new day resets the count", async () => {
    await checkRateLimit(req(), "ai-score");
    await checkRateLimit(req(), "ai-score");
    await checkRateLimit(req(), "ai-score"); // 3rd — at limit
    let r = await checkRateLimit(req(), "ai-score"); // 4th — over
    expect(r.ok).toBe(false);

    // advance to the next day
    vi.setSystemTime(new Date("2026-07-18T12:00:00Z"));
    r = await checkRateLimit(req(), "ai-score");
    expect(r.ok).toBe(true);
    expect(r.remaining).toBe(2);
  });

  it("counts separate IPs independently", async () => {
    await checkRateLimit(req("10.0.0.1"), "ai-score");
    await checkRateLimit(req("10.0.0.1"), "ai-score");
    await checkRateLimit(req("10.0.0.1"), "ai-score");
    const blocked = await checkRateLimit(req("10.0.0.1"), "ai-score");
    expect(blocked.ok).toBe(false);

    // a different IP has its own quota
    const other = await checkRateLimit(req("10.0.0.2"), "ai-score");
    expect(other.ok).toBe(true);
    expect(other.remaining).toBe(2);
  });

  // Regression: the limit used to be keyed on the client-supplied x-user-id, so
  // rotating that header minted a fresh daily quota on every request.
  it("cannot be bypassed by rotating x-user-id", async () => {
    await checkRateLimit(req("7.7.7.7", "uid-aaaaaaaa"), "ai-score");
    await checkRateLimit(req("7.7.7.7", "uid-bbbbbbbb"), "ai-score");
    await checkRateLimit(req("7.7.7.7", "uid-cccccccc"), "ai-score");
    const over = await checkRateLimit(req("7.7.7.7", "uid-dddddddd"), "ai-score");
    expect(over.ok).toBe(false);
    expect(over.remaining).toBe(0);
  });

  it("reads x-forwarded-for when x-real-ip is absent, taking the leftmost hop", async () => {
    const mk = () =>
      new Request("http://localhost/api/ai-score", {
        headers: { "x-forwarded-for": "1.2.3.4, 5.6.7.8" },
      });
    await checkRateLimit(mk(), "ai-score");
    await checkRateLimit(mk(), "ai-score");
    await checkRateLimit(mk(), "ai-score");
    const over = await checkRateLimit(mk(), "ai-score");
    expect(over.ok).toBe(false);

    // proves the key used 1.2.3.4 (leftmost), not the whole header value
    const same = await checkRateLimit(req("1.2.3.4"), "ai-score");
    expect(same.ok).toBe(false);
  });
});
