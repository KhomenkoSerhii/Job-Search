import { publicText } from "./network.ts";
import { arrangement } from "./match.ts";
import { stripHtml } from "../fetchers/shared.ts";
import type { DirectSource } from "./types.ts";
import type { RawJob } from "./sources.ts";

const LIST_URL = "https://career.intellias.com/vacancies/";
const AJAX_URL = new URL("/wp-admin/admin-ajax.php", LIST_URL).href;
const TARGET = /front.?end|react|full.?stack|javascript|software engineer|node(?:\.js|js)/i;
const MAX_PAGES = 30;

const text = (value: string) => stripHtml(value.replace(/&amp;/g, "&").replace(/&#39;/g, "'"));

export function intelliasLinks(html: string, base = LIST_URL): { url: string; label: string }[] {
  const links: { url: string; label: string }[] = [];
  for (const match of html.matchAll(/<a\b[^>]*href\s*=\s*["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    try {
      const url = new URL(match[1].replace(/&amp;/g, "&"), base);
      if (url.hostname === "career.intellias.com" && /^\/vacancy\//.test(url.pathname)) {
        // Cards contain more than their title (locations, job family and badges).
        // The title is the stable, user-visible field used for role matching.
        const cardTitle = match[2].match(/<div\b[^>]*class=["'][^"']*\bcard_title\b[^"']*["'][^>]*>([\s\S]*?)<\/div>/i)?.[1];
        links.push({ url: url.href, label: text(cardTitle || match[2]) });
      }
    } catch { /* malformed CMS links are ignored */ }
  }
  return [...new Map(links.map((link) => [link.url, link])).values()].map((link) => {
    const labels = links.filter((candidate) => candidate.url === link.url).map((candidate) => candidate.label);
    return { ...link, label: labels.sort((a, b) => Number(TARGET.test(b)) - Number(TARGET.test(a)) || b.length - a.length)[0] || link.label };
  });
}

interface VacancyPage {
  posts: string[];
  end: boolean;
  total: number;
}

function parseVacancyPage(value: string, page: number): VacancyPage {
  let payload: unknown;
  try { payload = JSON.parse(value); } catch { throw new Error(`Intellias: page ${page} did not return JSON`); }
  if (!payload || typeof payload !== "object") throw new Error(`Intellias: page ${page} returned an invalid pagination payload`);
  const record = payload as Record<string, unknown>;
  if (!Array.isArray(record.posts) || !record.posts.every((post) => typeof post === "string") || typeof record.end !== "boolean" || !Number.isInteger(record.total) || (record.total as number) < 0) {
    throw new Error(`Intellias: page ${page} returned an invalid pagination shape`);
  }
  return { posts: record.posts as string[], end: record.end, total: record.total as number };
}

async function fetchVacancyPage(page: number): Promise<VacancyPage> {
  const body = new URLSearchParams({ action: "fly_vacancies", page: String(page) });
  const response = await publicText(AJAX_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
    body: body.toString(),
  });
  if (response.url !== AJAX_URL) throw new Error(`Intellias: pagination page ${page} redirected (${response.url})`);
  return parseVacancyPage(response.text, page);
}

function pageLinks(posts: string[], page: number): { url: string; label: string }[] {
  return posts.map((post) => {
    const links = intelliasLinks(post);
    if (links.length !== 1) throw new Error(`Intellias: page ${page} has a card without exactly one official vacancy link`);
    return links[0];
  });
}

async function discoverIntelliasLinks(): Promise<{ links: { url: string; label: string }[]; total: number }> {
  // Use the same public API for every page, including page one. The rendered
  // list can be served from a stale cache while the AJAX catalogue is current.
  const first = await fetchVacancyPage(1);
  if (first.total === 0) {
    if (!first.end || first.posts.length) throw new Error("Intellias: empty pagination catalogue has an invalid end state");
    return { links: [], total: 0 };
  }
  if (!first.posts.length) throw new Error("Intellias: pagination returned an empty first page");

  const expectedLastPage = Math.ceil(first.total / first.posts.length);
  if (expectedLastPage > MAX_PAGES) throw new Error(`Intellias: pagination requires an unsafe number of pages (${expectedLastPage})`);
  const links = pageLinks(first.posts, 1);
  let ended = first.end;
  for (let page = 2; page <= expectedLastPage && !ended; page += 1) {
    const result = await fetchVacancyPage(page);
    if (result.total !== first.total) throw new Error("Intellias: pagination total changed during discovery");
    if (!result.posts.length && !result.end) throw new Error(`Intellias: pagination page ${page} is empty before its end`);
    links.push(...pageLinks(result.posts, page));
    ended = result.end;
  }
  if (!ended) throw new Error(`Intellias: pagination did not end by page ${expectedLastPage}`);
  const unique = [...new Map(links.map((link) => [link.url, link])).values()];
  if (unique.length !== first.total) throw new Error(`Intellias: catalogue coverage mismatch (found ${unique.length}, expected ${first.total})`);
  return { links: unique, total: first.total };
}

export function parseIntelliasDetail(html: string, url: string): RawJob {
  const parsedUrl = new URL(url);
  if (parsedUrl.hostname !== "career.intellias.com" || !/^\/vacancy\//.test(parsedUrl.pathname)) throw new Error(`Intellias: detail redirected outside vacancy path (${url})`);
  // Intellias' JSON-LD is organization boilerplate (title "Intellias" and a
  // benefits-only description). The rendered vacancy section is the source of
  // truth: its title and right column contain the actual role content.
  const heading = html.match(/<h1\b[^>]*class=["'][^"']*\bsingle-vacancy-title\b[^"']*["'][^>]*>([\s\S]*?)<\/h1>/i)?.[1];
  const content = html.match(/<section\b[^>]*class=["'][^"']*\bvacancy_content\b[^"']*["'][^>]*>([\s\S]*?)<\/section>/i)?.[1];
  const rightColumn = content?.match(/<div\b[^>]*class=["'][^"']*\bright\b[^"']*["'][^>]*>([\s\S]*)$/i)?.[1];
  if (!heading || !rightColumn) throw new Error(`Intellias: ${url} is not a rendered vacancy detail page`);
  const title = text(heading);
  const description = text(rightColumn).slice(0, 30000);
  if (/^(access denied|forbidden|all vacancies|find the role where your work matters)$/i.test(title)) throw new Error(`Intellias: ${url} returned a non-vacancy page`);
  if (!title || !description) throw new Error(`Intellias: vacancy ${url} has no title or description`);
  const details = content.match(/<div\b[^>]*class=["'][^"']*\bvi_card--details\b[^"']*["'][^>]*>([\s\S]*?)<\/div>\s*<div\b[^>]*class=["'][^"']*\bvi_buttons\b/i)?.[1] || "";
  const detailText = text(details);
  const remote = arrangement(detailText);
  const locations = detailText.match(/(?:Ukraine|Poland|Germany|Portugal|Spain|Croatia|Bulgaria|India|Egypt|Moldova|Romania|USA|United States)(?:,\s*(?:Ukraine|Poland|Germany|Portugal|Spain|Croatia|Bulgaria|India|Egypt|Moldova|Romania|USA|United States))*/gi) || [];
  return { title, url, applyUrl: url, description, locations: [...new Set(locations)], remote, published: null };
}

export async function fetchIntellias(source: DirectSource): Promise<{ jobs: RawJob[]; url: string; complete: boolean }> {
  if (new URL(source.url).hostname !== "career.intellias.com") throw new Error("Intellias adapter received a non-Intellias source");
  const page = await publicText(LIST_URL);
  const catalogue = await discoverIntelliasLinks();
  const candidates = catalogue.links.filter((link) => TARGET.test(link.label));
  const jobs: RawJob[] = [];
  let detailFailed = false;
  for (let index = 0; index < candidates.length; index += 3) {
    const results = await Promise.allSettled(candidates.slice(index, index + 3).map(async (link) => { const detail = await publicText(link.url); return parseIntelliasDetail(detail.text, detail.url); }));
    for (const result of results) {
      if (result.status === "fulfilled") jobs.push(result.value);
      else detailFailed = true;
    }
  }
  if (candidates.length && !jobs.length) throw new Error("Intellias: all target vacancy detail requests failed or returned non-vacancy pages");
  // `complete` refers to coverage of every catalogue card before title matching.
  // A failed target detail keeps it false so the worker cannot close known jobs.
  const uniqueJobs = [...new Map(jobs.map((job) => [job.url, job])).values()];
  return {
    jobs: uniqueJobs,
    url: page.url,
    // Closing is only safe when every catalogue card was a target and every
    // target detail parsed. A title-filtered scan cannot establish absence.
    complete: !detailFailed && candidates.length === catalogue.links.length && uniqueJobs.length === candidates.length,
  };
}

export { LIST_URL as INTELLIAS_LIST_URL };
