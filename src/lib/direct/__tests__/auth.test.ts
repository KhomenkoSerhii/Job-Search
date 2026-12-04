import { describe, it, expect, beforeEach } from "vitest";
import { ownerToken, checkSecret, isOwner, isWorker, isCron, requireOwner, OWNER_COOKIE } from "../auth";
const req = (headers: Record<string, string>) => new Request("https://app.test/api/direct", { headers });
beforeEach(() => { process.env.DIRECT_OWNER_SECRET = "owner-secret"; process.env.DIRECT_WORKER_TOKEN = "worker"; process.env.DIRECT_CRON_SECRET = "cron"; });
describe("direct auth", () => {
  it("signs a stable owner token that does not reveal the secret", () => {
    expect(ownerToken("owner-secret")).toMatch(/^[0-9a-f]{64}$/);
    expect(ownerToken("owner-secret")).toBe(ownerToken("owner-secret"));
    expect(ownerToken("owner-secret")).not.toContain("owner-secret");
  });
  it("compares secrets in constant time and rejects empty values", () => {
    expect(checkSecret("a", "a")).toBe(true); expect(checkSecret("a", "b")).toBe(false);
    expect(checkSecret("", "")).toBe(false); expect(checkSecret("ab", "a")).toBe(false);
  });
  it("recognises the owner cookie", () => {
    expect(isOwner(req({ cookie: `${OWNER_COOKIE}=${ownerToken("owner-secret")}` }))).toBe(true);
    expect(isOwner(req({ cookie: `${OWNER_COOKIE}=nope` }))).toBe(false);
    expect(() => requireOwner(req({}))).toThrow("Потрібен вхід");
  });
  it("finds the owner cookie among several with the same name (an old one for another path comes first)", () => {
    const good = `${OWNER_COOKIE}=${ownerToken("owner-secret")}`;
    const stale = `${OWNER_COOKIE}=${ownerToken("old-secret")}`;
    expect(isOwner(req({ cookie: `${stale}; ${good}` }))).toBe(true);
    expect(isOwner(req({ cookie: `${good}; ${stale}` }))).toBe(true);
    expect(isOwner(req({ cookie: `${stale}; ${OWNER_COOKIE}=nope` }))).toBe(false);
  });
  it("is closed when secrets are unset", () => {
    delete process.env.DIRECT_OWNER_SECRET; delete process.env.DIRECT_WORKER_TOKEN; delete process.env.DIRECT_CRON_SECRET;
    expect(isOwner(req({ cookie: `${OWNER_COOKIE}=${ownerToken("")}` }))).toBe(false);
    expect(isWorker(req({ authorization: "Bearer " }))).toBe(false);
    expect(isCron(req({ authorization: "Bearer " }))).toBe(false);
  });
  it("accepts bearer tokens", () => {
    expect(isWorker(req({ authorization: "Bearer worker" }))).toBe(true);
    expect(isCron(req({ authorization: "Bearer cron" }))).toBe(true);
    expect(isCron(req({ authorization: "Bearer worker" }))).toBe(false);
  });
});
