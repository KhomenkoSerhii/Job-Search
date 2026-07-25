import type { Job } from "../types";
import { fetchText, stripHtml, truncateDesc, toIso } from "./shared";

// Djinni is the main UA IT board; it has a public RSS with a primary_keyword
// filter. We pull several frontend/fullstack feeds and merge them (the same job
// repeats across feeds). The RSS returns neither a company nor a structured
// location — only the position, description (double-encoded HTML) and date. So
// company = "Djinni" (like dou → "dou"), and we tag the location with the market
// (Ukraine) + Remote when detected, otherwise the region filter would drop everything.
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
    // Djinni's description is entity-encoded HTML, so two stripHtml passes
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
  // If every feed failed, throw so the UI marks the source as failed.
  if (!byUrl.size && results.every((r) => r.status === "rejected")) {
    throw new Error("усі Djinni-стрічки недоступні");
  }
  return [...byUrl.values()];
}
