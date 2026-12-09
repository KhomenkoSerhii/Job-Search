import { beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { OWNER_COOKIE, ownerToken } from "@/lib/direct/auth";
import { guestToken } from "@/lib/direct/guest";
import { proxy } from "../proxy";

const SECRET = "owner-secret";
const req = (path: string, headers: Record<string, string> = {}) => new NextRequest(new URL(path, "https://app.example"), { headers });
const owner = { cookie: `${OWNER_COOKIE}=${ownerToken(SECRET)}` };

beforeEach(() => {
  process.env.DIRECT_OWNER_SECRET = SECRET;
});

describe("proxy", () => {
  it("redirects a page request without the key to /login, keeping where it was going", () => {
    const r = proxy(req("/?tab=inbox"));
    expect(r.status).toBe(307);
    const to = new URL(r.headers.get("location")!);
    expect(to.pathname).toBe("/login");
    expect(to.searchParams.get("next")).toBe("/?tab=inbox");
    expect(r.headers.get("cache-control")).toBe("no-store");
  });
  it("answers 401 to API calls without the key", async () => {
    const r = proxy(req("/api/state"));
    expect(r.status).toBe(401);
    expect(await r.json()).toEqual({ error: "Потрібен вхід" });
  });
  it("lets the owner cookie through", () => {
    expect(proxy(req("/", owner)).headers.get("x-middleware-next")).toBe("1");
    expect(proxy(req("/api/state", owner)).headers.get("x-middleware-next")).toBe("1");
  });
  it("refuses a forged cookie, and everything but the login page when no key is configured", () => {
    expect(proxy(req("/api/state", { cookie: `${OWNER_COOKIE}=${ownerToken("other")}` })).status).toBe(401);
    delete process.env.DIRECT_OWNER_SECRET;
    expect(proxy(req("/api/state", owner)).status).toBe(401);
    expect(proxy(req("/", owner)).status).toBe(307);
    expect(proxy(req("/login")).headers.get("x-middleware-next")).toBe("1");
  });
  it("serves a guest the guest reads and refuses everything else", async () => {
    const guest = { cookie: `jsb_guest=${guestToken(Date.now() + 60_000, SECRET)}` };
    expect(proxy(req("/?tab=inbox", guest)).headers.get("x-middleware-next")).toBe("1");
    const inbox = proxy(req("/api/direct/inbox?segment=matches", guest));
    expect(new URL(inbox.headers.get("x-middleware-rewrite")!).pathname).toBe("/api/guest/inbox");
    expect(new URL(inbox.headers.get("x-middleware-rewrite")!).search).toBe("?segment=matches");
    const write = proxy(new NextRequest(new URL("/api/direct", "https://app.example"), { method: "POST", headers: guest }));
    expect(write.status).toBe(403);
    expect(await write.json()).toEqual({ error: "Недоступно в гостьовому режимі" });
    expect(proxy(req("/api/state", guest)).status).toBe(403);
  });
  it("refuses a forged or expired guest cookie and tells an expired guest why", () => {
    for (const value of ["1", `${Date.now() + 60_000}.forged`, guestToken(Date.now() + 60_000, "other-secret")]) {
      expect(proxy(req("/api/direct/inbox", { cookie: `jsb_guest=${value}` })).status, value).toBe(401);
    }
    const expired = proxy(req("/?tab=inbox", { cookie: `jsb_guest=${guestToken(Date.now() - 1, SECRET)}` }));
    expect(expired.status).toBe(307);
    const to = new URL(expired.headers.get("location")!);
    expect(to.pathname).toBe("/login");
    expect(to.searchParams.get("guest")).toBe("expired");
  });
});
