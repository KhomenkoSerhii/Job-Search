import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/direct/db", () => {
  class DirectDbMissing extends Error {}
  return { DirectDbMissing, inbox: vi.fn() };
});

import * as db from "@/lib/direct/db";
import { OWNER_COOKIE, ownerToken } from "@/lib/direct/auth";
import { encodeCursor } from "@/lib/direct/feed";
import type { InboxJob } from "@/lib/direct/inbox";
import { GET } from "../inbox/route";

const SECRET = "owner-secret";
const owner = { cookie: `${OWNER_COOKIE}=${ownerToken(SECRET)}` };
const counts = { matches: 120, engineering: 3, startups: 7 };
const job = (id: string, firstSeen: string) => ({ id, firstSeen }) as unknown as InboxJob;
const get = (query = "", headers: HeadersInit = owner) => GET(new Request(`http://localhost/api/direct/inbox${query}`, { headers }));

beforeEach(() => {
  process.env.DIRECT_OWNER_SECRET = SECRET;
  vi.mocked(db.inbox).mockReset();
});

describe("GET /api/direct/inbox", () => {
  it("requires the owner", async () => {
    expect((await get("", {})).status).toBe(401);
    expect(db.inbox).not.toHaveBeenCalled();
  });
  it("rejects an unknown segment with 400", async () => {
    expect((await get("?segment=all")).status).toBe(400);
    expect(db.inbox).not.toHaveBeenCalled();
  });
  it("answers 503 when the database is not configured", async () => {
    vi.mocked(db.inbox).mockRejectedValue(new db.DirectDbMissing("missing"));
    expect((await get()).status).toBe(503);
  });
  it("passes the filter and cursor and returns counts and the next cursor on a full page", async () => {
    const jobs = Array.from({ length: 50 }, (_, i) => job(`j${i}`, `2026-12-01T10:${String(59 - i).padStart(2, "0")}:00.000Z`));
    vi.mocked(db.inbox).mockResolvedValue({ jobs, counts });
    const cursor = encodeCursor({ firstSeen: "2026-12-01T11:00:00.000Z", id: "x" });
    const r = await get(`?segment=startups&viewed=1&cursor=${cursor}`);
    expect(r.status).toBe(200);
    expect(r.headers.get("cache-control")).toBe("no-store");
    expect(vi.mocked(db.inbox).mock.calls[0]).toEqual([
      expect.objectContaining({ segment: "startups", viewed: true, includeReview: false }),
      { firstSeen: "2026-12-01T11:00:00.000Z", id: "x" },
      50,
    ]);
    const body = await r.json();
    expect(body.counts).toEqual(counts);
    expect(body.nextCursor).toBe(encodeCursor({ firstSeen: jobs[49].firstSeen, id: "j49", postedAt: jobs[49].firstSeen }));
  });
  it("returns no next cursor on the last page", async () => {
    vi.mocked(db.inbox).mockResolvedValue({ jobs: [job("a", "2026-12-01T10:00:00.000Z")], counts });
    expect((await (await get()).json()).nextCursor).toBeNull();
  });
});
