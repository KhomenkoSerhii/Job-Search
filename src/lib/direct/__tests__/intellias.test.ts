import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
const network = vi.hoisted(() => ({ publicText: vi.fn() }));
vi.mock("../network", () => network);
import { intelliasLinks, parseIntelliasDetail, fetchIntellias } from "../intellias";

describe("Intellias adapter", () => {
  it("extracts only official vacancy links and deduplicates them", () => {
    const html = `<h2>3 vacancies</h2><a href="/vacancy/react-engineer-1/">React Engineer</a><a href="https://career.intellias.com/vacancy/react-engineer-1/">Duplicate</a><a href="https://example.com/vacancy/nope">Nope</a>`;
    expect(intelliasLinks(html)).toEqual([{ url: "https://career.intellias.com/vacancy/react-engineer-1/", label: "React Engineer" }]);
  });

  it("uses the visible card title instead of all card text for matching", () => {
    const html = `<a href="/vacancy/qa-1/" class="card_item"><div class="card_title">Manual QA Engineer</div><div>React migration project</div></a>`;
    expect(intelliasLinks(html)).toEqual([{ url: "https://career.intellias.com/vacancy/qa-1/", label: "Manual QA Engineer" }]);
  });

  it("uses the rendered vacancy content instead of Intellias' generic JSON-LD", () => {
    const html = readFileSync(resolve(import.meta.dirname, "fixtures/intellias-detail.html"), "utf8");
    const job = parseIntelliasDetail(html, "https://career.intellias.com/vacancy/senior-full-stack-developer-kotlinjava-30877/");
    expect(job).toMatchObject({ title: "Senior Full-Stack Developer (Kotlin/Java)", url: "https://career.intellias.com/vacancy/senior-full-stack-developer-kotlinjava-30877/", applyUrl: "https://career.intellias.com/vacancy/senior-full-stack-developer-kotlinjava-30877/", remote: "remote", locations: ["Ukraine"], published: null });
    expect(job.description).toContain("Design and develop high-quality Java-based applications.");
    expect(job.description).not.toBe("What it’s like to work at Intellias");
  });

  it("uses API page one when cached SSR cards differ, then follows pagination through its end", async () => {
    const pageOne = readFileSync(resolve(import.meta.dirname, "fixtures/intellias-pagination-page1.json"), "utf8");
    const pageTwo = readFileSync(resolve(import.meta.dirname, "fixtures/intellias-pagination-page.json"), "utf8");
    network.publicText
      .mockResolvedValueOnce({ url: "https://career.intellias.com/vacancies/", text: `<a href="/vacancy/stale-react/" class="card_item"><div class="card_title">React Engineer</div></a><a href="/vacancy/stale-qa/" class="card_item"><div class="card_title">QA Engineer</div></a>` })
      .mockResolvedValueOnce({ url: "https://career.intellias.com/wp-admin/admin-ajax.php", text: pageOne })
      .mockResolvedValueOnce({ url: "https://career.intellias.com/wp-admin/admin-ajax.php", text: pageTwo })
      .mockResolvedValueOnce({ url: "https://career.intellias.com/vacancy/react-1/", text: `<section class="vacancy_content"><div class="right"><p>Build React applications.</p></div></section><h1 class="single-vacancy-title">React Engineer</h1>` })
      .mockResolvedValueOnce({ url: "https://career.intellias.com/vacancy/senior-full-stack-2/", text: `<section class="vacancy_content"><div class="right"><p>Build full-stack applications.</p></div></section><h1 class="single-vacancy-title">Senior Full-Stack Developer</h1>` });
    const result = await fetchIntellias({ id: "i", name: "Intellias", url: "https://career.intellias.com/vacancies/", enabled: true, status: "pending", known: {} });
    expect(result.complete).toBe(false);
    expect(result.jobs.map((job) => job.title)).toEqual(["React Engineer", "Senior Full-Stack Developer"]);
    expect(network.publicText).toHaveBeenNthCalledWith(2, "https://career.intellias.com/wp-admin/admin-ajax.php", expect.objectContaining({ method: "POST", body: "action=fly_vacancies&page=1" }));
    expect(network.publicText).toHaveBeenNthCalledWith(3, "https://career.intellias.com/wp-admin/admin-ajax.php", expect.objectContaining({ method: "POST", body: "action=fly_vacancies&page=2" }));
  });

  it("refuses to report completion when pagination does not reach its declared end", async () => {
    network.publicText
      .mockResolvedValueOnce({ url: "https://career.intellias.com/vacancies/", text: `<a href="/vacancy/react-1/" class="card_item"><div class="card_title">React Engineer</div></a><a href="/vacancy/qa-1/" class="card_item"><div class="card_title">QA Engineer</div></a>` })
      .mockResolvedValueOnce({ url: "https://career.intellias.com/wp-admin/admin-ajax.php", text: JSON.stringify({ posts: [
        `<a href="https://career.intellias.com/vacancy/react-1/" class="card_item"><div class="card_title">React Engineer</div></a>`,
        `<a href="https://career.intellias.com/vacancy/qa-1/" class="card_item"><div class="card_title">QA Engineer</div></a>`,
      ], end: false, total: 4 }) })
      .mockResolvedValueOnce({ url: "https://career.intellias.com/wp-admin/admin-ajax.php", text: JSON.stringify({ posts: [
        `<a href="https://career.intellias.com/vacancy/react-2/" class="card_item"><div class="card_title">React Engineer II</div></a>`,
        `<a href="https://career.intellias.com/vacancy/qa-2/" class="card_item"><div class="card_title">QA Engineer II</div></a>`,
      ], end: false, total: 4 }) });
    await expect(fetchIntellias({ id: "i", name: "Intellias", url: "https://career.intellias.com/vacancies/", enabled: true, status: "pending", known: {} })).rejects.toThrow(/did not end/);
  });

  it("supports an empty one-page API catalogue", async () => {
    network.publicText
      .mockResolvedValueOnce({ url: "https://career.intellias.com/vacancies/", text: "<h1>All vacancies</h1><p>stale SSR</p>" })
      .mockResolvedValueOnce({ url: "https://career.intellias.com/wp-admin/admin-ajax.php", text: JSON.stringify({ posts: [], end: true, total: 0 }) });
    await expect(fetchIntellias({ id: "i", name: "Intellias", url: "https://career.intellias.com/vacancies/", enabled: true, status: "pending", known: {} })).resolves.toMatchObject({ jobs: [], complete: true });
  });

  it("rejects list pages masquerading as vacancy details", () => {
    expect(() => parseIntelliasDetail("<h1>All vacancies</h1><main>163 vacancies</main>", "https://career.intellias.com/vacancies/")).toThrow(/outside vacancy path/);
  });

  it("uses the final URL and rejects a detail redirect to the catalogue", async () => {
    network.publicText
      .mockResolvedValueOnce({ url: "https://career.intellias.com/vacancies/", text: `<a href="/vacancy/react-1/" class="card_item"><div class="card_title">React Engineer</div></a>` })
      .mockResolvedValueOnce({ url: "https://career.intellias.com/wp-admin/admin-ajax.php", text: JSON.stringify({ posts: [
        `<a href="https://career.intellias.com/vacancy/react-1/" class="card_item"><div class="card_title">React Engineer</div></a>`,
      ], end: false, total: 2 }) })
      .mockResolvedValueOnce({ url: "https://career.intellias.com/wp-admin/admin-ajax.php", text: JSON.stringify({ posts: [
        `<a href="https://career.intellias.com/vacancy/qa-1/" class="card_item"><div class="card_title">QA Engineer</div></a>`,
      ], end: true, total: 2 }) })
      .mockResolvedValueOnce({ url: "https://career.intellias.com/vacancies/", text: "<h1>All vacancies</h1><main>163 vacancies</main>" });
    await expect(fetchIntellias({ id: "i", name: "Intellias", url: "https://career.intellias.com/vacancies/", enabled: true, status: "pending", known: {} })).rejects.toThrow(/all target vacancy detail requests failed/);
  });
});
