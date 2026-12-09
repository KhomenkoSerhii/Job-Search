import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/direct/db", async (importOriginal) => {
  const real = await importOriginal<typeof import("@/lib/direct/db")>();
  return { DirectDbMissing: real.DirectDbMissing, guestStart: vi.fn(), snapshot: vi.fn(), version: vi.fn(), getJob: vi.fn(), getJobByUrl: vi.fn(), inbox: vi.fn() };
});
import * as db from "@/lib/direct/db";
import { guestExpiry, guestToken } from "@/lib/direct/guest";
import { DELETE, POST } from "../route";
import { GET as directGET } from "../direct/route";
import { GET as inboxGET } from "../inbox/route";

const SECRET = "owner-secret";
const NOW = Date.parse("2026-12-09T12:00:00Z");
const post = (headers: Record<string, string> = {}) => POST(new Request("https://app.example/api/guest", { method: "POST", headers: { "x-nf-client-connection-ip": "203.0.113.7", ...headers } }));
const cookies = (r: Response) => Object.fromEntries(r.headers.getSetCookie().map((c) => [c.split("=")[0], c]));
const value = (c: string) => c.split(";")[0].split("=").slice(1).join("=");

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(NOW);
  process.env.DIRECT_OWNER_SECRET = SECRET;
  vi.mocked(db.guestStart).mockReset();
});
afterEach(() => vi.useRealTimers());

describe("POST /api/guest", () => {
  it("starts a 10-minute visit: a signed cookie until then and a device id", async () => {
    vi.mocked(db.guestStart).mockResolvedValue(NOW);
    const r = await post();
    expect(r.status).toBe(200);
    const c = cookies(r);
    expect(guestExpiry(value(c.jsb_guest), NOW, SECRET)).toBe(NOW + 600_000);
    expect(c.jsb_guest).toContain("Max-Age=600");
    expect(c.jsb_guest.toLowerCase()).toContain("httponly");
    expect(value(c.jsb_device)).toMatch(/^[\w-]{36}$/);
    const keys = vi.mocked(db.guestStart).mock.calls[0][0];
    expect(keys.map((k) => k.split(":")[0])).toEqual(["ip", "dev"]);
  });
  it("keeps the end time when the guest enters again during the visit, and reuses the device id", async () => {
    vi.mocked(db.guestStart).mockResolvedValue(NOW - 4 * 60_000);
    const r = await post({ cookie: "jsb_device=device-1234" });
    const c = cookies(r);
    expect(guestExpiry(value(c.jsb_guest), NOW, SECRET)).toBe(NOW + 6 * 60_000);
    expect(value(c.jsb_device)).toBe("device-1234");
  });
  it("refuses a second visit the same day with 429 and no guest cookie", async () => {
    vi.mocked(db.guestStart).mockResolvedValue(NOW - 3 * 3600_000);
    const r = await post();
    expect(r.status).toBe(429);
    expect((await r.json()).error).toMatch(/вже використано/);
    expect(cookies(r).jsb_guest).toBeUndefined();
  });
  it("fails closed when the database errs, and lets a guest in without a database (local runs)", async () => {
    vi.mocked(db.guestStart).mockRejectedValue(new Error("db down"));
    expect((await post()).status).toBe(503);
    vi.mocked(db.guestStart).mockRejectedValue(new db.DirectDbMissing("no db"));
    expect((await post()).status).toBe(200);
    delete process.env.DIRECT_OWNER_SECRET;
    expect((await post()).status).toBe(503);
  });
  it("DELETE ends the visit but keeps the device id", () => {
    const set = DELETE().headers.getSetCookie();
    expect(set).toHaveLength(1);
    expect(set[0]).toMatch(/^jsb_guest=;.*Max-Age=0/);
  });
});

describe("guest read routes", () => {
  const guest = () => ({ cookie: `jsb_guest=${guestToken(NOW + 60_000, SECRET)}` });
  const get = (fn: typeof directGET, path: string, headers: Record<string, string> = guest()) => fn(new Request(`https://app.example${path}`, { headers }));

  it("serve the real snapshot without the personal data", async () => {
    vi.mocked(db.snapshot).mockResolvedValue({
      revision: 3, jobs: [{ id: "j1" }], sources: [{ id: "s1" }], applications: [{ id: "a1" }],
      candidate: { name: "Owner", email: "owner@example.com", phone: "+380", linkedin: "x", github: "y", location: "Kyiv", resumeName: "cv.pdf" },
    } as never);
    const r = await get(directGET, "/api/guest/direct");
    expect(r.status).toBe(200);
    const body = await r.json();
    expect(body.jobs).toEqual([{ id: "j1" }]);
    expect(body.applications).toEqual([]);
    expect(Object.values(body.candidate).every((v) => v === "")).toBe(true);
    expect(JSON.stringify(body)).not.toContain("owner@example.com");
  });
  it("serve one job and the version, refuse other actions", async () => {
    vi.mocked(db.getJob).mockResolvedValue({ id: "j1", description: "d" } as never);
    expect(await (await get(directGET, "/api/guest/direct?action=job&id=j1")).json()).toEqual({ id: "j1", description: "d" });
    vi.mocked(db.version).mockResolvedValue({ revision: 3, workerHeartbeat: null, lastScan: null });
    expect((await get(directGET, "/api/guest/direct?action=version")).status).toBe(200);
    expect((await get(directGET, "/api/guest/direct?action=resume")).status).toBe(403);
  });
  it("serve the real Inbox, and fall back to the demo data only without a database", async () => {
    vi.mocked(db.inbox).mockResolvedValue({ jobs: [], counts: { matches: 1, engineering: 2, startups: 3 } });
    expect((await (await get(inboxGET, "/api/guest/inbox?segment=matches")).json()).counts).toEqual({ matches: 1, engineering: 2, startups: 3 });
    vi.mocked(db.inbox).mockRejectedValue(new db.DirectDbMissing("no db"));
    expect((await (await get(inboxGET, "/api/guest/inbox?segment=matches")).json()).jobs.length).toBeGreaterThan(0);
  });
  it("refuse a caller without a valid guest visit", async () => {
    expect((await get(directGET, "/api/guest/direct", {})).status).toBe(401);
    expect((await get(inboxGET, "/api/guest/inbox", { cookie: `jsb_guest=${guestToken(NOW - 1, SECRET)}` })).status).toBe(401);
  });
});
