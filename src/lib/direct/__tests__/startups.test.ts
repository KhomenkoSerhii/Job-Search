import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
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
