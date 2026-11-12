// Fallback for catalog companies whose own site has no ATS or JobPosting markup, or
// doesn't answer: the company's vacancy feed on DOU (jobs.dou.ua/vacancies/<slug>/feeds/).
// The feed holds the 25 newest vacancies with full descriptions, so a full feed may be
// truncated and is reported as incomplete (jobs missing from it are not closed).
// Requests are spaced across the process, and these sources are rechecked every 6 hours.
import { publicText } from "./network";
import { arrangement } from "./match";
import { parseDouFeed } from "../fetchers/dou";
import { toIso } from "../fetchers/shared";
import type { RawJob } from "./sources";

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

export async function fetchDouCompany(slug: string): Promise<{ jobs: RawJob[]; complete: boolean }> {
  const url = douFeedUrl(slug);
  const page = await spaced(() => publicText(url));
  return douJobs(page.text);
}
