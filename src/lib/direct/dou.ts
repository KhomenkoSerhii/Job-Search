// Fallback for catalog companies whose own site has no ATS or JobPosting markup, or
// doesn't answer: the company's vacancy feed on DOU (jobs.dou.ua/vacancies/<slug>/feeds/).
// The feed holds the 25 newest vacancies with full descriptions, so a full feed may be
// truncated and is reported as incomplete (jobs missing from it are not closed).
// Requests are spaced across the process, and these sources are rechecked every 6 hours.
import { publicText } from "./network.ts";
import { arrangement } from "./match.ts";
import { isDouCategoryUrl } from "./ids.ts";
export { isDouCategoryUrl };
import { parseDouFeed } from "../fetchers/dou.ts";
import { toIso } from "../fetchers/shared.ts";
import type { RawJob } from "./sources.ts";

export const DOU_FEED_LIMIT = 25;
export const DOU_RECHECK_MINUTES = 360;
const DOU_GAP_MS = 500;

export function douSlug(douUrl: string): string {
  return /jobs\.dou\.ua\/companies\/([\w-]+)/.exec(douUrl)?.[1] ?? "";
}

export function douFeedUrl(slug: string): string {
  if (!/^[\w-]+$/.test(slug)) throw new Error("Невалідна назва компанії DOU");
  return `https://jobs.dou.ua/vacancies/${slug}/feeds/`;
}

export function douJobs(xml: string): { jobs: RawJob[]; complete: boolean } {
  if (!/<rss[\s>]/i.test(xml)) throw new Error("DOU: відповідь не схожа на RSS");
  const items = parseDouFeed(xml);
  const jobs = items.filter((i) => i.title && i.link).map((i) => ({
    title: i.title, url: i.link, applyUrl: i.link, description: i.description,
    locations: i.location ? [i.location] : [],
    remote: arrangement(i.location),
    published: toIso(i.pubDate),
  }));
  return { jobs, complete: items.length < DOU_FEED_LIMIT };
}

let queue: Promise<unknown> = Promise.resolve();
const pause = () => new Promise((r) => setTimeout(r, DOU_GAP_MS));
// One request at a time with a short gap, so a full scan stays around 2 requests a second.
function spaced<T>(work: () => Promise<T>): Promise<T> {
  const run = queue.then(work);
  queue = run.then(pause, pause);
  return run;
}

/** DOU category feeds (jobs.dou.ua/vacancies/feeds/?category=…): the 25 newest vacancies of a category across all companies. */
export const DOU_CATEGORIES = ["Front End", "Fullstack", "JavaScript", "Node.js"] as const;

export function douCategoryUrl(category: string): string {
  return `https://jobs.dou.ua/vacancies/feeds/?category=${encodeURIComponent(category)}`;
}

/** Jobs of a category feed with each vacancy's own company; never complete (the feed is truncated). */
export function douCategoryJobs(xml: string): RawJob[] {
  if (!/<rss[\s>]/i.test(xml)) throw new Error("DOU: відповідь не схожа на RSS");
  return parseDouFeed(xml)
    .filter((i) => i.title && i.link)
    .map((i) => ({
      title: i.title, url: i.link, applyUrl: i.link, description: i.description,
      locations: i.location ? [i.location] : [],
      remote: arrangement(i.location),
      published: toIso(i.pubDate),
      ...(i.company ? { company: i.company } : {}),
    }));
}

export async function fetchDouCategory(url: string): Promise<{ jobs: RawJob[]; url: string; complete: boolean }> {
  if (!isDouCategoryUrl(url)) throw new Error("DOU category adapter received a non-category source");
  const page = await spaced(() => publicText(url));
  return { jobs: douCategoryJobs(page.text), url, complete: false };
}

export async function fetchDouCompany(slug: string): Promise<{ jobs: RawJob[]; complete: boolean }> {
  const url = douFeedUrl(slug);
  const page = await spaced(() => publicText(url));
  return douJobs(page.text);
}
