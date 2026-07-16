import type { Job } from "../types";
import { fetchJson, stripHtml, toIso, truncateDesc } from "./shared";

interface JobicyJob {
  jobTitle: string;
  companyName: string;
  url: string;
  jobGeo?: string;
  pubDate?: string;
  jobExcerpt?: string;
  jobDescription?: string;
}

interface JobicyResponse {
  jobs?: JobicyJob[];
}

export async function jobicy(): Promise<Job[]> {
  const d = (await fetchJson(
    "https://jobicy.com/api/v2/remote-jobs?count=100",
  )) as JobicyResponse;
  return (d.jobs || []).map((j) => ({
    id: `jobicy:${j.url}`,
    source: "jobicy",
    company: j.companyName,
    title: j.jobTitle,
    url: j.url,
    locations: [j.jobGeo].filter((x): x is string => Boolean(x)),
    remote: true,
    published: toIso(j.pubDate ?? null),
    description: truncateDesc(
      stripHtml(`${j.jobExcerpt || ""} ${j.jobDescription || ""}`),
    ),
  }));
}
