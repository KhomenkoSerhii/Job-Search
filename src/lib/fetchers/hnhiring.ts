import type { Job } from "../types";
import { fetchJson, stripHtml, toIso, truncateDesc } from "./shared";

interface AlgoliaSearchHit {
  objectID: string;
}

interface AlgoliaSearchResponse {
  hits?: AlgoliaSearchHit[];
}

interface AlgoliaItemChild {
  id: number;
  text?: string | null;
  created_at?: string;
  deleted?: boolean;
  dead?: boolean;
}

interface AlgoliaItemResponse {
  children?: AlgoliaItemChild[];
}

const MAX_COMMENTS = 200;
const MAX_TITLE_LEN = 120;

export async function hnhiring(): Promise<Job[]> {
  const search = (await fetchJson(
    'https://hn.algolia.com/api/v1/search_by_date?query="who is hiring"&tags=story,author_whoishiring&hitsPerPage=1',
  )) as AlgoliaSearchResponse;
  const threadId = search.hits?.[0]?.objectID;
  if (!threadId) return [];

  const thread = (await fetchJson(
    `https://hn.algolia.com/api/v1/items/${threadId}`,
  )) as AlgoliaItemResponse;

  const children = (thread.children || [])
    .filter((c) => c && c.text && !c.deleted && !c.dead)
    .slice(0, MAX_COMMENTS);

  return children.map((c) => {
    const rawText = c.text || "";
    const firstParagraph = rawText.split(/<p>/i)[0];
    let title = stripHtml(firstParagraph).slice(0, MAX_TITLE_LEN);
    if (!title) title = "(без назви)";
    const company = title.includes("|") ? title.split("|")[0].trim() : "";
    const url = `https://news.ycombinator.com/item?id=${c.id}`;
    return {
      id: `hnhiring:${url}`,
      source: "hnhiring",
      company,
      title,
      url,
      locations: [],
      remote: /remote/i.test(rawText),
      published: toIso(c.created_at ?? null),
      description: truncateDesc(stripHtml(rawText)),
    };
  });
}
