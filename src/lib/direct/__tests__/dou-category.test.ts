import { beforeEach, describe, expect, it, vi } from "vitest";
const network = vi.hoisted(() => ({ publicText: vi.fn() }));
vi.mock("../network", () => network);
import { DOU_CATEGORIES, douCategoryJobs, douCategoryUrl, fetchDouCategory } from "../dou";
import { canonical, idFor, isDouCategoryUrl } from "../ids";
import { fetchSource } from "../sources";
import { applyResult, nextCheckFor, HTML_RECHECK_MINUTES } from "../scan-core";
import type { DirectSource, ScanSource } from "../types";

const feed = (items: string) => `<?xml version="1.0"?><rss version="2.0"><channel>${items}</channel></rss>`;
const item = (title: string, id: number, description = "React and TypeScript.") =>
  `<item><title>${title}</title><link>https://jobs.dou.ua/companies/acme/vacancies/${id}/?utm_source=jobsrss</link><description>${description}</description><pubDate>Mon, 30 Nov 2026 10:00:00 +0200</pubDate></item>`;
const URL_FE = douCategoryUrl("Front End");
const NOW = Date.parse("2026-12-01T10:00:00Z");

beforeEach(() => {
  network.publicText.mockReset();
});

describe("DOU category feeds", () => {
  it("builds and recognises category URLs (the ids the 0007 migration inserts)", () => {
    expect(URL_FE).toBe("https://jobs.dou.ua/vacancies/feeds/?category=Front%20End");
    expect(isDouCategoryUrl(URL_FE)).toBe(true);
    expect(isDouCategoryUrl("https://jobs.dou.ua/vacancies/acme/feeds/")).toBe(false);
    expect(isDouCategoryUrl("not a url")).toBe(false);
    expect(DOU_CATEGORIES.map((c) => idFor(canonical(douCategoryUrl(c))))).toEqual([
      "b99aa66aa0ce2a7d310b3ae5", "a4bc2c5bb1eac2922f2611ec", "98824817423e5eea73bc56e2", "f6cc601f06f219f244d5a1ef",
    ]);
  });

  it("keeps each vacancy's own company, location and remote arrangement", () => {
    const jobs = douCategoryJobs(feed(item("Senior Front-end Developer в Acme, віддалено", 1) + item("React Developer в Beta Corp, $3000, Київ", 2)));
    expect(jobs.map((j) => [j.title, j.company, j.remote])).toEqual([
      ["Senior Front-end Developer", "Acme", "remote"],
      ["React Developer", "Beta Corp", "unknown"],
    ]);
  });

  it("rejects non-RSS responses", () => {
    expect(() => douCategoryJobs("<html>captcha</html>")).toThrow(/RSS/);
  });

  it("is routed by fetchSource and never reported complete", async () => {
    network.publicText.mockResolvedValue({ text: feed(item("Frontend Developer в Acme, віддалено", 1)), url: URL_FE });
    const source = { id: "d", name: "DOU · Front End", url: URL_FE, enabled: true, status: "pending", known: {} } as DirectSource;
    const result = await fetchSource(source);
    expect(network.publicText).toHaveBeenCalledWith(URL_FE);
    expect(result.complete).toBe(false);
    expect(result.jobs[0].company).toBe("Acme");
    await expect(fetchDouCategory("https://example.com")).rejects.toThrow();
  });

  it("is rechecked every interval like an ATS board", () => {
    expect(Date.parse(nextCheckFor({ url: URL_FE }, 30, undefined, NOW)) - NOW).toBe(30 * 60000);
    expect(Date.parse(nextCheckFor({ url: "https://acme.example" }, 30, undefined, NOW)) - NOW).toBe(HTML_RECHECK_MINUTES * 60000);
  });

  it("stores the vacancy's company, not the source name, and the canonical vacancy URL", () => {
    const source: ScanSource = { id: "d", name: "DOU · Front End", url: URL_FE, enabled: true, status: "pending", known: {} };
    const jobs = douCategoryJobs(feed(item("React Developer в Acme, віддалено", 7)));
    const r = applyResult({
      lane: "main", source, old: [], now: NOW, manual: false, fullScanRunning: false, queueApplications: true, hasApplication: () => false,
      settings: { monitoring: true, autoApply: false, intervalMinutes: 30, dailyLimit: 10 },
      result: { status: "fulfilled", value: { jobs, url: URL_FE, complete: false } },
    });
    expect(r.payload.upsert[0].company).toBe("Acme");
    expect(r.payload.upsert[0].url).toBe("https://jobs.dou.ua/companies/acme/vacancies/7");
    expect(r.payload.close).toEqual([]);
  });
});
