import type { Job } from "@/lib/types";
import { stripHtml, truncateDesc, toIso, fetchText } from "./shared";

const FEED_URL = "https://jobs.dou.ua/vacancies/feeds/?category=Front%20End";

function tag(block: string, name: string): string {
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"));
  if (!m) return "";
  // DOU RSS wraps values in CDATA
  return m[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1").trim();
}

// DOU RSS: title in the format "Position в Company[, City]" (Ukrainian " в " separator)
export async function fetchDou(): Promise<Job[]> {
  const xml = await fetchText(FEED_URL);

  const items = xml.match(/<item>[\s\S]*?<\/item>/g) || [];
  return items.map((item) => {
    const rawTitle = stripHtml(tag(item, "title"));
    const link = tag(item, "link");
    // DOU returns entity-encoded HTML inside CDATA — needs two passes:
    // the first decodes &lt;p&gt; into tags, the second strips them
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
