import { describe, expect, it } from "vitest";
import { clientIp, guestExpiry, guestKeys, guestToken } from "../guest";

const SECRET = "owner-secret";

describe("guest token", () => {
  it("holds its end time, signed with the owner key", () => {
    const now = 1_000_000;
    const token = guestToken(now + 600_000, SECRET);
    expect(guestExpiry(token, now, SECRET)).toBe(now + 600_000);
    expect(guestExpiry(token, now + 600_000, SECRET)).toBeNull();
    expect(guestExpiry(token, now, "other")).toBeNull();
    expect(guestExpiry(token, now, "")).toBeNull();
  });
  it("cannot be extended or made up", () => {
    const now = 1_000_000;
    const [, sig] = guestToken(now + 600_000, SECRET).split(".");
    for (const forged of [`${now + 9_000_000}.${sig}`, "1", "", ".abc", `${now + 600_000}`, `abc.${sig}`, `${now + 600_000}.${sig}x`]) {
      expect(guestExpiry(forged, now, SECRET), forged).toBeNull();
    }
    expect(guestExpiry(undefined, now, SECRET)).toBeNull();
  });
});

describe("guest keys", () => {
  it("hash the IP address and the device, never keep them raw", () => {
    const keys = guestKeys("203.0.113.7", "device-1234", SECRET);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toMatch(/^ip:[0-9a-f]{32}$/);
    expect(keys[1]).toMatch(/^dev:[0-9a-f]{32}$/);
    expect(keys.join()).not.toContain("203.0.113.7");
    expect(guestKeys("203.0.113.7", "device-5678", SECRET)[0]).toBe(keys[0]);
    expect(guestKeys(null, "device-1234", SECRET)).toEqual([keys[1]]);
  });
  it("read the client IP from the host's headers", () => {
    const r = (h: Record<string, string>) => new Request("https://x.example", { headers: h });
    expect(clientIp(r({ "x-nf-client-connection-ip": "198.51.100.1", "x-forwarded-for": "10.0.0.1" }))).toBe("198.51.100.1");
    expect(clientIp(r({ "x-forwarded-for": "198.51.100.2, 10.0.0.1" }))).toBe("198.51.100.2");
    expect(clientIp(r({}))).toBeNull();
  });
});
