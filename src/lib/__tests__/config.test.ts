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

const { saveUserConfig, getProfile } = await import("../config");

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
