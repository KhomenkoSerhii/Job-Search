import type { Job } from "@/lib/types";
import { stripHtml, truncateDesc, toIso, USER_AGENT, FETCH_TIMEOUT_MS } from "./shared";

const FEED_URL = "https://jobs.dou.ua/vacancies/feeds/?category=Front%20End";

function tag(block: string, name: string): string {
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"));
  if (!m) return "";
  // RSS DOU загортає значення в CDATA
  return m[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1").trim();
}

// RSS DOU: title формату "Посада в Company[, Місто]"
export async function fetchDou(): Promise<Job[]> {
  const r = await fetch(FEED_URL, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: { "User-Agent": USER_AGENT, Accept: "application/rss+xml, text/xml" },
  });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const xml = await r.text();

  const items = xml.match(/<item>[\s\S]*?<\/item>/g) || [];
  return items.map((item) => {
    const rawTitle = stripHtml(tag(item, "title"));
    const link = tag(item, "link");
    // DOU віддає entity-закодований HTML усередині CDATA — треба два проходи:
    // перший декодує &lt;p&gt; у теги, другий їх прибирає
    const description = truncateDesc(stripHtml(stripHtml(tag(item, "description"))));
    const pubDate = tag(item, "pubDate");

    const sepIdx = rawTitle.lastIndexOf(" в ");
    const title = sepIdx > 0 ? rawTitle.slice(0, sepIdx) : rawTitle;
    const tail = sepIdx > 0 ? rawTitle.slice(sepIdx + 3) : "";
    const commaIdx = tail.indexOf(",");
    const company = (commaIdx > 0 ? tail.slice(0, commaIdx) : tail).trim() || "dou";
    const location = commaIdx > 0 ? tail.slice(commaIdx + 1).trim() : "";

    return {
      id: `dou:${link}`,
      source: "dou" as const,
      company,
      title,
      url: link,
      locations: location ? [location] : [],
      remote: /remote|віддален/i.test(rawTitle + " " + description),
      published: toIso(pubDate),
      description,
    };
  });
}
