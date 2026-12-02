import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/direct/db", () => {
  class DirectDbMissing extends Error {}
  return { DirectDbMissing, feed: vi.fn() };
});

import * as db from "@/lib/direct/db";
import { OWNER_COOKIE, ownerToken } from "@/lib/direct/auth";
import { encodeCursor, type FeedJob } from "@/lib/direct/feed";
import { GET } from "../feed/route";

const SECRET = "owner-secret";
const owner = { cookie: `${OWNER_COOKIE}=${ownerToken(SECRET)}` };
const job = (id: string, firstSeen: string) => ({ id, firstSeen }) as unknown as FeedJob;

beforeEach(() => {
  process.env.DIRECT_OWNER_SECRET = SECRET;
  vi.mocked(db.feed).mockReset();
});

describe("GET /api/direct/feed", () => {
  it("requires the owner", async () => {
    const r = await GET(new Request("http://localhost/api/direct/feed"));
    expect(r.status).toBe(401);
    expect(db.feed).not.toHaveBeenCalled();
  });
  it("rejects invalid filters with 400", async () => {
    const r = await GET(new Request("http://localhost/api/direct/feed?role=designer", { headers: owner }));
    expect(r.status).toBe(400);
  });
  it("passes the parsed filter and cursor and returns the next cursor on a full page", async () => {
    const jobs = Array.from({ length: 50 }, (_, i) => job(`j${i}`, `2026-12-01T10:${String(59 - i).padStart(2, "0")}:00.000Z`));
    vi.mocked(db.feed).mockResolvedValue({ jobs, total: 120 });
    const cursor = encodeCursor({ firstSeen: "2026-12-01T11:00:00.000Z", id: "x" });
    const r = await GET(new Request(`http://localhost/api/direct/feed?role=backend&openToUa=1&cursor=${cursor}`, { headers: owner }));
    expect(r.status).toBe(200);
    expect(vi.mocked(db.feed).mock.calls[0]).toEqual([
      expect.objectContaining({ roles: ["backend"], openToUa: true }),
      { firstSeen: "2026-12-01T11:00:00.000Z", id: "x" },
      50,
    ]);
    const body = await r.json();
    expect(body.total).toBe(120);
    // No publish date on the last row: the found date is its "posted" key.
    expect(body.nextCursor).toBe(encodeCursor({ firstSeen: jobs[49].firstSeen, id: "j49", postedAt: jobs[49].firstSeen }));
  });
  it("returns no next cursor on the last page", async () => {
    vi.mocked(db.feed).mockResolvedValue({ jobs: [job("a", "2026-12-01T10:00:00.000Z")], total: 1 });
    const body = await (await GET(new Request("http://localhost/api/direct/feed", { headers: owner }))).json();
    expect(body.nextCursor).toBeNull();
  });
});
