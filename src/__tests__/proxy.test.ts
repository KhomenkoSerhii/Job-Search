import { beforeEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { OWNER_COOKIE, ownerToken } from "@/lib/direct/auth";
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
});
