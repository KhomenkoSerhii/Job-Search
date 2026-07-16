import type { Job } from "../types";
import { fetchJson, stripHtml, toIso, truncateDesc } from "./shared";

interface GreenhouseJob {
  title: string;
  absolute_url: string;
  location?: { name?: string };
  offices?: { name: string }[];
  first_published?: string;
  updated_at?: string;
  content?: string;
}

interface GreenhouseResponse {
  jobs?: GreenhouseJob[];
}

export async function greenhouse(slug: string): Promise<Job[]> {
  const d = (await fetchJson(
    `https://boards-api.greenhouse.io/v1/boards/${slug}/jobs?content=true`,
  )) as GreenhouseResponse;
  return (d.jobs || []).map((j) => ({
    id: `greenhouse:${j.absolute_url}`,
    source: "greenhouse",
    company: slug,
    title: j.title,
    url: j.absolute_url,
    locations: [j.location?.name, ...(j.offices || []).map((o) => o.name)].filter(
      (x): x is string => Boolean(x),
    ),
    remote: /remote/i.test(j.location?.name || ""),
    published: toIso(j.first_published ?? j.updated_at ?? null),
    description: truncateDesc(
      stripHtml(
        (j.content || "")
          .replace(/&lt;/g, "<")
          .replace(/&gt;/g, ">")
          .replace(/&amp;/g, "&"),
      ),
    ),
  }));
}
