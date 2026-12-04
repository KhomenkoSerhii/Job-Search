import { describe, expect, it } from "vitest";
import { gate, safeNext } from "../app-gate";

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

describe("safeNext", () => {
  it("keeps same-site paths and drops everything else", () => {
    expect(safeNext("/?tab=inbox")).toBe("/?tab=inbox");
    expect(safeNext("/terms")).toBe("/terms");
    for (const bad of [null, "", "https://evil.example", "//evil.example", "/\\evil.example", "javascript:alert(1)", "/login?next=/x"]) {
      expect(safeNext(bad), String(bad)).toBe("/");
    }
  });
});
