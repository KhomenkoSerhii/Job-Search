import { describe, expect, it } from "vitest";
import { demoPath, gate, safeNext } from "../app-gate";

const anon = { owner: false, bearer: false, telegramSecret: false };

describe("gate", () => {
  it("lets the owner in everywhere", () => {
    for (const pathname of ["/", "/terms", "/api/state", "/api/jobs", "/api/direct", "/api/direct/inbox"]) {
      expect(gate({ ...anon, owner: true, pathname }), pathname).toBe("allow");
    }
  });
  it("sends anyone else from pages to the login page", () => {
    for (const pathname of ["/", "/terms", "/privacy", "/anything"]) expect(gate({ ...anon, pathname }), pathname).toBe("login");
  });
  it("refuses every API route without the key", () => {
    for (const pathname of ["/api", "/api/state", "/api/jobs", "/api/settings", "/api/ai-score", "/api/cover-letter", "/api/probe", "/api/direct", "/api/direct/inbox"]) {
      expect(gate({ ...anon, pathname }), pathname).toBe("unauthorized");
    }
    // A bearer header opens only the machine routes, which check it themselves.
    for (const pathname of ["/api/state", "/api/jobs", "/api/cover-letter"]) expect(gate({ ...anon, bearer: true, pathname }), pathname).toBe("unauthorized");
    // The Telegram header opens only the Telegram webhook.
    expect(gate({ ...anon, telegramSecret: true, pathname: "/api/cron" })).toBe("unauthorized");
    // Lookalike prefixes are not machine routes.
    expect(gate({ ...anon, bearer: true, pathname: "/api/cronjob" })).toBe("unauthorized");
    expect(gate({ ...anon, bearer: true, pathname: "/api/directory" })).toBe("unauthorized");
  });
  it("lets machine callers with their secret header through to the route, which checks it", () => {
    expect(gate({ ...anon, bearer: true, pathname: "/api/cron" })).toBe("allow");
    expect(gate({ ...anon, bearer: true, pathname: "/api/direct/tick" })).toBe("allow");
    expect(gate({ ...anon, bearer: true, pathname: "/api/direct" })).toBe("allow");
    expect(gate({ ...anon, telegramSecret: true, pathname: "/api/telegram" })).toBe("allow");
  });
  it("keeps only the login page, its endpoint and icons public", () => {
    for (const pathname of ["/login", "/api/direct/login", "/robots.txt", "/favicon.ico", "/icon.svg", "/apple-icon", "/manifest.webmanifest"]) {
      expect(gate({ ...anon, pathname }), pathname).toBe("allow");
    }
    expect(gate({ ...anon, pathname: "/login/x" })).toBe("login");
  });
});

describe("gate for a guest (demo mode)", () => {
  const guest = { ...anon, guest: true };
  it("opens every page", () => {
    for (const pathname of ["/", "/terms", "/login"]) expect(gate({ ...guest, pathname }), pathname).toBe("allow");
  });
  it("answers the Inbox and Monitor reads from the demo data", () => {
    for (const pathname of ["/api/direct", "/api/direct/inbox"]) expect(gate({ ...guest, method: "GET", pathname }), pathname).toBe("demo");
    expect(demoPath("/api/direct")).toBe("/api/demo/direct");
    expect(demoPath("/api/direct/inbox")).toBe("/api/demo/inbox");
    expect(demoPath("/api/state")).toBeNull();
    expect(demoPath("constructor")).toBeNull();
    expect(gate({ ...guest, method: "GET", pathname: "/api/demo/inbox" })).toBe("allow");
  });
  it("refuses every write and everything that touches real data or costs resources", () => {
    const refused: [string, string][] = [
      ["POST", "/api/direct"], ["POST", "/api/direct/tick"], ["GET", "/api/direct/tick"], ["POST", "/api/demo/inbox"],
      ["GET", "/api/state"], ["PUT", "/api/state"], ["POST", "/api/jobs"], ["GET", "/api/settings"], ["POST", "/api/settings"],
      ["POST", "/api/ai-score"], ["POST", "/api/cover-letter"], ["GET", "/api/probe"], ["GET", "/api/cron"], ["POST", "/api/telegram"],
    ];
    for (const [method, pathname] of refused) expect(gate({ ...guest, method, pathname }), `${method} ${pathname}`).toBe("forbidden");
  });
  it("lets anyone switch the guest mode and still log in as the owner", () => {
    expect(gate({ ...anon, method: "POST", pathname: "/api/guest" })).toBe("allow");
    expect(gate({ ...guest, method: "POST", pathname: "/api/direct/login" })).toBe("allow");
  });
  it("gives the owner the real routes even with a guest cookie", () => {
    expect(gate({ ...guest, owner: true, method: "GET", pathname: "/api/direct/inbox" })).toBe("allow");
  });
});

describe("safeNext", () => {
  it("keeps same-site paths and drops everything else", () => {
    expect(safeNext("/?tab=inbox")).toBe("/?tab=inbox");
    expect(safeNext("/terms")).toBe("/terms");
    for (const bad of [null, "", "https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "/login?next=/x"]) {
      expect(safeNext(bad), String(bad)).toBe("/");
    }
  });
});
