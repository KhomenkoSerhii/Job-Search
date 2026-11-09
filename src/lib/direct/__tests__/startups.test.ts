import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtemp, mkdir, writeFile, utimes } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
let dir = "";
beforeEach(async () => { vi.resetModules(); dir = await mkdtemp(path.join(tmpdir(), "startups-")); vi.spyOn(process, "cwd").mockReturnValue(dir); });
afterEach(() => vi.restoreAllMocks());
describe("startupList", () => {
  it("is empty when the file is missing", async () => { const { startupList } = await import("../store"); expect(await startupList()).toEqual([]); });
  it("is empty for invalid JSON or a non-array", async () => {
    await mkdir(path.join(dir, "research/startups"), { recursive: true });
    await writeFile(path.join(dir, "research/startups/startups.json"), "{}");
    const { startupList } = await import("../store"); expect(await startupList()).toEqual([]);
  });
  it("builds ids from board URLs and skips bad or duplicate entries", async () => {
    await mkdir(path.join(dir, "research/startups"), { recursive: true });
    await writeFile(path.join(dir, "research/startups/startups.json"), JSON.stringify([{ name: "Acme", ats: "ashby:acme" }, { name: "Acme 2", ats: "ashby:acme" }, { name: "Bad", ats: "nope" }, { ats: "lever:x" }]));
    const { startupList, idFor, canonical } = await import("../store");
    const list = await startupList();
    expect(list).toEqual([{ id: idFor(canonical("https://jobs.ashbyhq.com/acme")), name: "Acme", ats: "ashby:acme", url: "https://jobs.ashbyhq.com/acme" }]);
  });
});
describe("startupList reload", () => {
  const file = () => path.join(dir, "research/startups/startups.json");
  it("re-reads only when the mtime changes", async () => {
    await mkdir(path.join(dir, "research/startups"), { recursive: true });
    await writeFile(file(), JSON.stringify([{ name: "A", ats: "ashby:a" }])); await utimes(file(), 1000, 1000);
    const { startupList } = await import("../store");
    expect((await startupList()).map(x => x.name)).toEqual(["A"]);
    await writeFile(file(), JSON.stringify([{ name: "B", ats: "ashby:b" }])); await utimes(file(), 1000, 1000);
    expect((await startupList()).map(x => x.name)).toEqual(["A"]);
    await utimes(file(), 2000, 2000);
    expect((await startupList()).map(x => x.name)).toEqual(["B"]);
  });
  it("does not cache failures", async () => {
    await mkdir(path.join(dir, "research/startups"), { recursive: true });
    await writeFile(file(), "oops"); await utimes(file(), 1000, 1000);
    const { startupList } = await import("../store");
    expect(await startupList()).toEqual([]);
    await writeFile(file(), JSON.stringify([{ name: "A", ats: "ashby:a" }])); await utimes(file(), 1000, 1000);
    expect(await startupList()).toHaveLength(1);
  });
});
describe("refreshStatus", () => {
  it("classifies refresh records", async () => {
    const { refreshStatus } = await import("../startups-refresh"), now = Date.parse("2026-01-01T01:00:00Z");
    expect(refreshStatus(undefined, now)).toBe("idle");
    expect(refreshStatus({ status: "running", startedAt: "2026-01-01T00:40:00Z" }, now)).toBe("running");
    expect(refreshStatus({ status: "running", startedAt: "2026-01-01T00:20:00Z" }, now)).toBe("stale");
    expect(refreshStatus({ status: "running", startedAt: "bad" }, now)).toBe("stale");
    expect(refreshStatus({ status: "done", startedAt: "x" }, now)).toBe("done");
    expect(refreshStatus({ status: "error", startedAt: "x" }, now)).toBe("error");
  });
});
