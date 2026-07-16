import { describe, expect, it } from "vitest";
import { getUid, userKey } from "../user";

describe("userKey", () => {
  it("owner (uid=null) uses legacy jss:<suffix> keys", () => {
    expect(userKey(null, "statuses")).toBe("jss:statuses");
    expect(userKey(null, "seen")).toBe("jss:seen");
    expect(userKey(null, "config")).toBe("jss:config");
    expect(userKey(null, "cron-seen")).toBe("jss:cron-seen");
  });

  it("uid uses namespaced jss:u:<uid>:<suffix> keys", () => {
    expect(userKey("test-uid-12345678", "statuses")).toBe(
      "jss:u:test-uid-12345678:statuses",
    );
    expect(userKey("test-uid-12345678", "config")).toBe(
      "jss:u:test-uid-12345678:config",
    );
  });
});

describe("getUid", () => {
  function reqWith(header: string | undefined): Request {
    return new Request("https://example.com/api/state", {
      headers: header !== undefined ? { "x-user-id": header } : {},
    });
  }

  it("returns null when the header is absent", () => {
    expect(getUid(reqWith(undefined))).toBeNull();
  });

  it("returns null for a too-short uid", () => {
    expect(getUid(reqWith("short"))).toBeNull();
  });

  it("returns null for a uid with invalid characters", () => {
    expect(getUid(reqWith("abcdefg_12345678"))).toBeNull();
    expect(getUid(reqWith("abcdefg 12345678"))).toBeNull();
  });

  it("returns null for a uid over 64 chars", () => {
    expect(getUid(reqWith("a".repeat(65)))).toBeNull();
  });

  it("accepts a valid uid (8-64 alphanumeric/hyphen chars)", () => {
    expect(getUid(reqWith("test-uid-12345678"))).toBe("test-uid-12345678");
    expect(getUid(reqWith("a".repeat(8)))).toBe("a".repeat(8));
    expect(getUid(reqWith("a".repeat(64)))).toBe("a".repeat(64));
  });
});
