import type { Job } from "@/lib/types";
import { stripHtml, truncateDesc, toIso, fetchText } from "./shared.ts";

const FEED_URL = "https://jobs.dou.ua/vacancies/feeds/?category=Front%20End";

export interface DouItem {
  title: string;
  company: string;
  location: string;
  salary: string;
  link: string;
  description: string;
  pubDate: string;
}

function tag(block: string, name: string): string {
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"));
  if (!m) return "";
  // DOU RSS wraps values in CDATA
  return m[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1").trim();
}

const SALARY = /^(?:від|до|from|up to)?\s*[$€₴]|\d\s*(?:грн|uah)/i;

// DOU RSS: title in the format "Position в Company[, salary][, City]" (Ukrainian " в "
// separator), e.g. "React Dev в Acme, від $4000, віддалено". The title is entity-encoded
// twice (&amp;nbsp;), like the description. Shared by the category feed below and the
// per-company feeds of the direct monitor.
export function parseDouFeed(xml: string): DouItem[] {
  const items = xml.match(/<item>[\s\S]*?<\/item>/g) || [];
  return items.map((item) => {
    const rawTitle = stripHtml(stripHtml(tag(item, "title")));
    const sepIdx = rawTitle.lastIndexOf(" в ");
    const [company = "", ...details] = (sepIdx > 0 ? rawTitle.slice(sepIdx + 3) : "").split(",").map((part) => part.trim());
    return {
      title: sepIdx > 0 ? rawTitle.slice(0, sepIdx) : rawTitle,
      company,
      location: details.filter((part) => !SALARY.test(part)).join(", "),
      salary: details.filter((part) => SALARY.test(part)).join(", "),
      link: tag(item, "link"),
      // DOU returns entity-encoded HTML inside CDATA — needs two passes:
      // the first decodes &lt;p&gt; into tags, the second strips them
      description: stripHtml(stripHtml(tag(item, "description"))),
      pubDate: tag(item, "pubDate"),
    };
  });
}

export async function fetchDou(): Promise<Job[]> {
  const xml = await fetchText(FEED_URL);

  return parseDouFeed(xml).map((item) => {
    const description = truncateDesc(item.description);
    return {
      id: `dou:${item.link}`,
      source: "dou" as const,
      company: item.company || "dou",
      title: item.title,
      url: item.link,
      locations: item.location ? [item.location] : [],
      salary: item.salary || null,
      remote: /remote|віддален/i.test(`${item.title} в ${item.company} ${item.location} ${description}`),
      published: toIso(item.pubDate),
      description,
    };
  });
}
