import { describe, expect, it, vi, beforeEach } from "vitest";
import type { AppSettings } from "../types";

// In-memory fake KV store — lets us test the merge/delete semantics of
// saveUserConfig without hitting a real Upstash REST endpoint.
const store = new Map<string, unknown>();

vi.mock("../kv", () => ({
  KV_PREFIX: "jss:",
  kvEnabled: () => true,
  kvGetJSON: vi.fn(async (key: string) => (store.has(key) ? store.get(key) : null)),
  kvSetJSON: vi.fn(async (key: string, value: unknown) => {
    store.set(key, value);
  }),
}));

const {
  saveUserConfig,
  getProfile,
  getUserCronFilters,
  getDigestPaused,
  deleteBotConfig,
  getDigestSettings,
} = await import("../config");

describe("saveUserConfig", () => {
  beforeEach(() => {
    store.clear();
  });

  it("saves a profile alongside existing telegram fields (merge, not overwrite)", async () => {
    await saveUserConfig(null, { telegramToken: "tok", telegramChatId: "123" });
    await saveUserConfig(null, { profile: "Senior FE, remote only" });

    const saved = store.get("jss:config") as AppSettings;
    expect(saved).toEqual({
      telegramToken: "tok",
      telegramChatId: "123",
      profile: "Senior FE, remote only",
    });
  });

  it("empty string for profile deletes the field", async () => {
    await saveUserConfig(null, { profile: "something" });
    await saveUserConfig(null, { profile: "" });

    const saved = store.get("jss:config") as AppSettings;
    expect(saved.profile).toBeUndefined();
  });

  it("is namespaced per uid", async () => {
    await saveUserConfig("test-uid-12345678", { profile: "user profile" });
    expect(store.get("jss:u:test-uid-12345678:config")).toEqual({
      profile: "user profile",
    });
    expect(store.get("jss:config")).toBeUndefined();
  });

  it("digestPaused: true sets the flag, false deletes it (merge, not overwrite)", async () => {
    await saveUserConfig(null, { telegramToken: "tok", telegramChatId: "123" });
    await saveUserConfig(null, { digestPaused: true });

    let saved = store.get("jss:config") as AppSettings;
    expect(saved).toEqual({
      telegramToken: "tok",
      telegramChatId: "123",
      digestPaused: true,
    });
    expect(await getDigestPaused(null)).toBe(true);

    await saveUserConfig(null, { digestPaused: false });
    saved = store.get("jss:config") as AppSettings;
    expect(saved.digestPaused).toBeUndefined();
    expect(await getDigestPaused(null)).toBe(false);
  });
});

describe("saveUserConfig cronCompanies", () => {
  beforeEach(() => {
    store.clear();
  });

  it("saves cronCompanies alongside other fields (merge, not overwrite)", async () => {
    await saveUserConfig(null, { cronKeywords: "react" });
    await saveUserConfig(null, { cronCompanies: "ashby:linear, greenhouse:gitlab" });

    const saved = store.get("jss:config") as AppSettings;
    expect(saved).toEqual({
      cronKeywords: "react",
      cronCompanies: "ashby:linear, greenhouse:gitlab",
    });
  });

  it("empty string for cronCompanies deletes the field", async () => {
    await saveUserConfig(null, { cronCompanies: "ashby:linear" });
    await saveUserConfig(null, { cronCompanies: "" });

    const saved = store.get("jss:config") as AppSettings;
    expect(saved.cronCompanies).toBeUndefined();
  });

  it("is namespaced per uid, like the other digest fields", async () => {
    await saveUserConfig("test-uid-12345678", { cronCompanies: "lever:spotify" });
    expect(store.get("jss:u:test-uid-12345678:config")).toEqual({
      cronCompanies: "lever:spotify",
    });
    expect(store.get("jss:config")).toBeUndefined();
  });
});

describe("getDigestSettings companies field", () => {
  beforeEach(() => {
    store.clear();
  });

  it("returns null when cronCompanies is unset", async () => {
    const digest = await getDigestSettings(null);
    expect(digest.companies).toBeNull();
  });

  it("returns the saved cronCompanies string verbatim (parsing happens at the route level)", async () => {
    await saveUserConfig(null, { cronCompanies: "ashby:linear\ngreenhouse:gitlab" });
    const digest = await getDigestSettings(null);
    expect(digest.companies).toBe("ashby:linear\ngreenhouse:gitlab");
  });
});

describe("deleteBotConfig", () => {
  beforeEach(() => {
    store.clear();
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, json: async () => ({ ok: true }) })),
    );
  });

  it("removes telegram fields and digestPaused but keeps profile/cron filters", async () => {
    await saveUserConfig(null, {
      telegramToken: "tok",
      telegramChatId: "123",
      profile: "Senior FE",
      cronKeywords: "react",
      cronRegions: "Europe",
      digestPaused: true,
    });

    await deleteBotConfig(null);

    const saved = store.get("jss:config") as AppSettings;
    expect(saved).toEqual({
      profile: "Senior FE",
      cronKeywords: "react",
      cronRegions: "Europe",
    });
  });

  it("is a no-op-safe when nothing was ever saved", async () => {
    await deleteBotConfig(null);
    expect(await getDigestPaused(null)).toBe(false);
  });
});

describe("getProfile", () => {
  beforeEach(() => {
    store.clear();
  });

  it("returns null when nothing is saved", async () => {
    expect(await getProfile(null)).toBeNull();
  });

  it("returns the saved profile without falling back to env", async () => {
    await saveUserConfig(null, { profile: "Senior FE" });
    expect(await getProfile(null)).toBe("Senior FE");
  });
});

describe("getUserCronFilters", () => {
  beforeEach(() => {
    store.clear();
    delete process.env.CRON_KEYWORDS;
  });

  it("falls back to global defaults for both fields when nothing is saved", async () => {
    const filters = await getUserCronFilters(null);
    expect(filters).toEqual({
      keywords: "frontend, front-end, react, typescript, fullstack, full stack",
      regions: "Ukraine, Poland, Europe, EMEA, Remote",
    });
  });

  it("falls back per-field: only keywords saved keeps default regions", async () => {
    await saveUserConfig("test-uid-12345678", { cronKeywords: "golang, backend" });
    const filters = await getUserCronFilters("test-uid-12345678");
    expect(filters).toEqual({
      keywords: "golang, backend",
      regions: "Ukraine, Poland, Europe, EMEA, Remote",
    });
  });

  it("falls back per-field: only regions saved keeps default keywords", async () => {
    await saveUserConfig("test-uid-12345678", { cronRegions: "Germany" });
    const filters = await getUserCronFilters("test-uid-12345678");
    expect(filters).toEqual({
      keywords: "frontend, front-end, react, typescript, fullstack, full stack",
      regions: "Germany",
    });
  });

  it("uses CRON_KEYWORDS env as the keywords default when set", async () => {
    process.env.CRON_KEYWORDS = "rust, systems";
    const filters = await getUserCronFilters(null);
    expect(filters?.keywords).toBe("rust, systems");
  });
});
