import type { Job } from "../types";
import { fetchText, stripHtml, truncateDesc, toIso } from "./shared";

// Djinni — головний UA IT-борд, має публічний RSS з фільтром за primary_keyword.
// Тягнемо кілька фронтенд/фулстек-стрічок і зливаємо (у різних стрічках та сама
// вакансія повторюється). RSS не віддає ні компанію, ні структуровану локацію —
// лише посаду, опис (подвійно закодований HTML) і дату. Тому company = "Djinni"
// (як dou → "dou"), а локацію тегуємо ринком (Ukraine) + Remote за детектом,
// інакше region-фільтр відсіяв би все.
const FEEDS = ["JavaScript", "React.js", "Node.js", "Fullstack"].map(
  (kw) => `https://djinni.co/jobs/rss/?primary_keyword=${encodeURIComponent(kw)}`,
);

function tag(block: string, name: string): string {
  const m = block.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"));
  if (!m) return "";
  return m[1].replace(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/, "$1").trim();
}

function parseFeed(xml: string): Job[] {
  const items = xml.match(/<item>[\s\S]*?<\/item>/g) || [];
  return items.map((item) => {
    const title = stripHtml(tag(item, "title"));
    const link = tag(item, "link") || tag(item, "guid");
    // опис у Djinni — entity-закодований HTML, тому два проходи stripHtml
    const description = truncateDesc(stripHtml(stripHtml(tag(item, "description"))));
    const pubDate = tag(item, "pubDate");
    const remote = /\bremote\b|remotely|віддален|world\s?wide/i.test(
      `${title} ${description}`,
    );
    return {
      id: `djinni:${link}`,
      source: "djinni" as const,
      company: "Djinni",
      title,
      url: link,
      locations: remote ? ["Remote", "Ukraine"] : ["Ukraine"],
      remote,
      published: toIso(pubDate),
      description,
    };
  });
}

export async function fetchDjinni(): Promise<Job[]> {
  const results = await Promise.allSettled(FEEDS.map((u) => fetchText(u)));
  const byUrl = new Map<string, Job>();
  for (const res of results) {
    if (res.status !== "fulfilled") continue;
    for (const job of parseFeed(res.value)) {
      if (job.url && !byUrl.has(job.url)) byUrl.set(job.url, job);
    }
  }
  // Якщо всі стрічки впали — кидаємо помилку, щоб UI показав джерело як збійне.
  if (!byUrl.size && results.every((r) => r.status === "rejected")) {
    throw new Error("усі Djinni-стрічки недоступні");
  }
  return [...byUrl.values()];
}
