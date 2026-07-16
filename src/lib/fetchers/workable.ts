import type { Job } from "../types";
import { fetchJson, stripHtml, toIso, truncateDesc } from "./shared";

interface WorkableJob {
  title: string;
  url: string;
  city?: string;
  country?: string;
  telecommuting?: boolean;
  created_at?: string;
  description?: string;
}

interface WorkableResponse {
  jobs?: WorkableJob[];
}

export async function workable(slug: string): Promise<Job[]> {
  const d = (await fetchJson(
    `https://apply.workable.com/api/v1/widget/accounts/${slug}?details=false`,
  )) as WorkableResponse;
  return (d.jobs || []).map((j) => ({
    id: `workable:${j.url}`,
    source: "workable",
    company: slug,
    title: j.title,
    url: j.url,
    locations: [[j.city, j.country].filter(Boolean).join(", ")].filter(Boolean),
    remote: !!j.telecommuting,
    published: toIso(j.created_at ?? null),
    description: truncateDesc(j.description ? stripHtml(j.description) : ""),
  }));
}
