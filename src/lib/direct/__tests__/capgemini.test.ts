import { beforeEach, describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
const network = vi.hoisted(() => ({ publicText: vi.fn() }));
vi.mock("../network", () => network);
import { capgeminiListings, capgeminiTargets, parseCapgeminiDetail, fetchCapgemini } from "../capgemini";
import { fetchSource } from "../sources";
import type { DirectSource } from "../types";

const fixture = (name: string) => readFileSync(resolve(import.meta.dirname, "fixtures", name), "utf8");
const JOB_URL = "https://careers.capgemini.com/job/Kyiv-Senior-ReactExtJS-Engineer/1461916433/";
const SECOND_TARGET = "<url><loc>https://careers.capgemini.com/job/Lviv-Frontend-Engineer/999/</loc></url>";
const source = { id: "s1", name: "Capgemini Engineering Ukraine", url: "https://capgemini-engineering.com.ua/", enabled: true, status: "error", known: {} } as DirectSource;

/** A sitemap large enough to pass the sanity check: the fixture plus filler vacancies elsewhere. */
function bigSitemap(extra = "") {
  const filler = Array.from({ length: 600 }, (_, i) => `<url><loc>https://careers.capgemini.com/job/Paris-Consultant/${100000 + i}/</loc></url>`).join("");
  return fixture("capgemini-sitemap.xml").replace("</urlset>", `${filler}${extra}</urlset>`);
}

// Braces matter: a function returned from beforeEach is run as teardown.
beforeEach(() => {
  network.publicText.mockReset();
});

describe("Capgemini adapter", () => {
  it("reads vacancy URLs, readable labels and lastmod from the sitemap", () => {
    const listings = capgeminiListings(fixture("capgemini-sitemap.xml"));
    expect(listings.length).toBe(32);
    expect(listings).toContainEqual({ url: JOB_URL, label: "Kyiv Senior ReactExtJS Engineer", lastmod: expect.any(String) });
  });

  it("keeps only Ukrainian vacancies with a frontend-related title", () => {
    const xml = `<urlset>
      <url><loc>https://careers.capgemini.com/job/Kyiv-Senior-React-Engineer-%28Ext-JS-Sencha%29/1/</loc></url>
      <url><loc>https://careers.capgemini.com/job/Kyiv-DevOps-Engineer-%28AWS%29/2/</loc></url>
      <url><loc>https://careers.capgemini.com/job/Paris-React-Developer/3/</loc></url>
      <url><loc>https://careers.capgemini.com/job/Ivano-Frankivsk-Fullstack-Engineer/4/</loc></url>
      <url><loc>https://example.com/job/Kyiv-React/5/</loc></url>
    </urlset>`;
    expect(capgeminiTargets(capgeminiListings(xml)).map((l) => l.label)).toEqual([
      "Kyiv Senior React Engineer (Ext JS Sencha)",
      "Ivano Frankivsk Fullstack Engineer",
    ]);
  });

  it("parses title, description, locations, work model and date from a detail page", () => {
    const job = parseCapgeminiDetail(fixture("capgemini-job.html"), JOB_URL);
    expect(job.title).toBe("Senior React/ExtJS Engineer");
    expect(job.description).toContain("Capgemini Engineering");
    expect(job.description).not.toMatch(/<[a-z]/i);
    expect(job.locations).toEqual(expect.arrayContaining(["Lviv, UA", "Odesa, UA"]));
    expect(new Set(job.locations).size).toBe(job.locations.length);
    expect(job.remote).toBe("remote");
    expect(job.published).toBe("2026-11-30T00:00:00.000Z");
    expect(job.applyUrl).toBe(JOB_URL);
  });

  it("rejects pages that are not vacancy details", () => {
    expect(() => parseCapgeminiDetail("<html><h1>Search jobs</h1></html>", JOB_URL)).toThrow(/not a vacancy detail page/);
  });

  it("fetches only target detail pages and reports a complete pass", async () => {
    network.publicText.mockImplementation(async (url: string) =>
      url.endsWith("/sitemap.xml") ? { text: bigSitemap(), url } : { text: fixture("capgemini-job.html"), url },
    );
    const result = await fetchCapgemini(source);
    const detailCalls = network.publicText.mock.calls.filter(([url]) => !String(url).endsWith("/sitemap.xml"));
    expect(detailCalls.length).toBe(result.jobs.length);
    expect(detailCalls.map(([url]) => url)).toContain(JOB_URL);
    expect(result.complete).toBe(true);
  });

  it("is incomplete when a detail page fails, so known vacancies are not closed", async () => {
    let first = true;
    network.publicText.mockImplementation(async (url: string) => {
      if (url.endsWith("/sitemap.xml")) return { text: bigSitemap(SECOND_TARGET), url };
      if (first) { first = false; throw new Error("HTTP 503"); }
      return { text: fixture("capgemini-job.html"), url };
    });
    const result = await fetchCapgemini(source);
    expect(result.complete).toBe(false);
    expect(result.jobs.length).toBeGreaterThan(0);
  });

  it("refuses a suspiciously small sitemap instead of closing everything", async () => {
    network.publicText.mockResolvedValue({ text: fixture("capgemini-sitemap.xml"), url: "https://careers.capgemini.com/sitemap.xml" });
    await expect(fetchCapgemini(source)).rejects.toThrow(/format may have changed/);
  });

  it("routes Capgemini sources to the adapter", async () => {
    network.publicText.mockImplementation(async (url: string) =>
      url.endsWith("/sitemap.xml") ? { text: bigSitemap(), url } : { text: fixture("capgemini-job.html"), url },
    );
    const result = await fetchSource(source);
    expect(result.url).toBe("https://careers.capgemini.com/");
    expect(result.jobs.some((job) => job.url === JOB_URL)).toBe(true);
  });
});
