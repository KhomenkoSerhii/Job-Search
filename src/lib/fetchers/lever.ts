import type { Job } from "../types";
import { fetchJson, stripHtml, toIso, truncateDesc } from "./shared";

interface LeverJob {
  text: string;
  hostedUrl: string;
  categories?: { location?: string; allLocations?: string[] };
  country?: string;
  workplaceType?: string;
  createdAt?: number;
  descriptionPlain?: string;
  description?: string;
}

export async function lever(slug: string): Promise<Job[]> {
  const d = (await fetchJson(
    `https://api.lever.co/v0/postings/${slug}?mode=json`,
  )) as LeverJob[];
  return (d || []).map((j) => {
    const loc = j.categories?.location;
    return {
      id: `lever:${j.hostedUrl}`,
      source: "lever",
      company: slug,
      title: j.text,
      url: j.hostedUrl,
      locations: [loc, j.country, ...(j.categories?.allLocations || [])].filter(
        (x): x is string => Boolean(x),
      ),
      remote: j.workplaceType === "remote" || /remote/i.test(loc || ""),
      published: toIso(j.createdAt ?? null),
      description: truncateDesc(j.descriptionPlain || stripHtml(j.description)),
    };
  });
}
