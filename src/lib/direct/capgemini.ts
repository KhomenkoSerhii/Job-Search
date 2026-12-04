import { publicText } from "./network.ts";
import { arrangement } from "./match.ts";
import { stripHtml } from "../fetchers/shared.ts";
import type { DirectSource } from "./types.ts";
import type { RawJob } from "./sources.ts";

// Capgemini publishes vacancies on its own SAP SuccessFactors career site.
// The search page renders through /services/ (disallowed in robots.txt), so
// the allowed sitemap.xml is the catalogue: every vacancy URL starts with its
// primary city (/job/Kyiv-Senior-React-Engineer/1461906733/). Detail pages
// carry schema.org JobPosting microdata with the description and locations.
const SITE = "https://careers.capgemini.com/";
const SITEMAP_URL = new URL("/sitemap.xml", SITE).href;
/** Hosts of Capgemini sources: the catalogue lists the Ukrainian site, results point at the career site. */
export const CAPGEMINI_HOSTS = new Set(["careers.capgemini.com", "capgemini-engineering.com.ua"]);
const UA_CITY = /^(Kyiv|Kiev|Lviv|Kharkiv|Odesa|Odessa|Dnipro|Vinnytsia|Rivne|Zaporizhzhia|Ivano Frankivsk|Ternopil|Uzhhorod|Chernivtsi) /i;
const TARGET = /front.?end|react|full.?stack|javascript|typescript|software engineer|node(?:\.?js)?\b/i;
// The global sitemap holds thousands of vacancies; far fewer means its format
// changed, and treating that as complete would close every known vacancy.
const MIN_SITEMAP_JOBS = 500;
const MAX_DETAILS = 25;
const CONCURRENCY = 3;

const decode = (value: string) =>
  value.replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");

export interface CapgeminiListing { url: string; label: string; lastmod: string | null }

/** Vacancy URLs from the career-site sitemap; the label is the readable slug ("Kyiv Senior React Engineer (Ext JS Sencha)"). */
export function capgeminiListings(xml: string): CapgeminiListing[] {
  const listings: CapgeminiListing[] = [];
  for (const m of xml.matchAll(/<url>\s*<loc>([^<]+)<\/loc>(?:\s*<lastmod>([^<]+)<\/lastmod>)?/g)) {
    let url: URL;
    try { url = new URL(decode(m[1].trim())); } catch { continue; }
    if (url.hostname !== "careers.capgemini.com") continue;
    const slug = /^\/job\/([^/]+)\/\d+\/?$/.exec(url.pathname)?.[1];
    if (!slug) continue;
    let label: string;
    try { label = decodeURIComponent(slug); } catch { label = slug; }
    listings.push({ url: url.href, label: label.replace(/-/g, " "), lastmod: m[2]?.trim() || null });
  }
  return [...new Map(listings.map((listing) => [listing.url, listing])).values()];
}

/** Ukrainian vacancies whose title looks relevant to the frontend/fullstack profile. */
export function capgeminiTargets(listings: CapgeminiListing[]): CapgeminiListing[] {
  return listings.filter((listing) => UA_CITY.test(listing.label) && TARGET.test(listing.label));
}

function isoDate(value: string | undefined): string | null {
  if (!value) return null;
  const time = Date.parse(value);
  return Number.isNaN(time) ? null : new Date(time).toISOString();
}

export function parseCapgeminiDetail(html: string, url: string, lastmod: string | null = null): RawJob {
  const title = stripHtml(decode(html.match(/itemprop="title"[^>]*>([\s\S]*?)</i)?.[1] ?? "")).trim();
  // The description body sits in span.jobdescription, closed together with its itemprop wrapper.
  const body = html.match(/class="jobdescription"[^>]*>([\s\S]*?)<\/span>\s*<\/span>/i)?.[1];
  if (!title || !body) throw new Error(`Capgemini: ${url} is not a vacancy detail page`);
  const description = stripHtml(decode(body)).slice(0, 30000);
  if (!description) throw new Error(`Capgemini: vacancy ${url} has no description`);
  const locations = [...new Set([...html.matchAll(/itemprop="streetAddress"\s+content="([^"]+)"/gi)].map((m) => decode(m[1]).trim()))];
  // Recruiters tag the work model with LinkedIn hashtags (#LI-Remote, #LI-Hybrid, #LI-Onsite).
  const tag = /#LI-(Remote|Hybrid|Onsite)\b/i.exec(description)?.[1].toLowerCase();
  const remote: RawJob["remote"] =
    tag === "remote" ? "remote" : tag === "hybrid" ? "hybrid" : tag === "onsite" ? "office" : arrangement(locations.join(" "));
  const published = isoDate(html.match(/itemprop="datePosted"\s+content="([^"]+)"/i)?.[1]) ?? isoDate(lastmod ?? undefined);
  return { title, url, applyUrl: url, description, locations, remote, published };
}

export async function fetchCapgemini(source: DirectSource): Promise<{ jobs: RawJob[]; url: string; complete: boolean }> {
  if (!CAPGEMINI_HOSTS.has(new URL(source.url).hostname)) throw new Error("Capgemini adapter received a non-Capgemini source");
  const sitemap = await publicText(SITEMAP_URL);
  const listings = capgeminiListings(sitemap.text);
  if (listings.length < MIN_SITEMAP_JOBS) throw new Error(`Capgemini: sitemap lists only ${listings.length} vacancies, format may have changed`);
  const targets = capgeminiTargets(listings);
  const batch = targets.slice(0, MAX_DETAILS);
  const jobs: RawJob[] = [];
  let failed = 0;
  for (let i = 0; i < batch.length; i += CONCURRENCY) {
    const results = await Promise.allSettled(
      batch.slice(i, i + CONCURRENCY).map(async (listing) => {
        const page = await publicText(listing.url);
        return parseCapgeminiDetail(page.text, listing.url, listing.lastmod);
      }),
    );
    for (const result of results) {
      if (result.status === "fulfilled") jobs.push(result.value);
      else failed++;
    }
  }
  if (batch.length && !jobs.length) throw new Error(`Capgemini: none of ${batch.length} vacancy pages could be read`);
  // Only a full, error-free pass may close vacancies that disappeared.
  return { jobs, url: SITE, complete: failed === 0 && batch.length === targets.length };
}
