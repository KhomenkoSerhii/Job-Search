import type { Job } from "../types";
import { fetchJson, stripHtml, toIso, truncateDesc } from "./shared";

interface ArbeitnowJob {
  title: string;
  company_name: string;
  url: string;
  location?: string;
  remote?: boolean;
  created_at?: number; // unix seconds
  description?: string;
}

interface ArbeitnowResponse {
  data?: ArbeitnowJob[];
}

export async function arbeitnow(): Promise<Job[]> {
  const d = (await fetchJson(
    "https://www.arbeitnow.com/api/job-board-api",
  )) as ArbeitnowResponse;
  return (d.data || []).map((j) => ({
    id: `arbeitnow:${j.url}`,
    source: "arbeitnow",
    company: j.company_name,
    title: j.title,
    url: j.url,
    locations: [j.location].filter((x): x is string => Boolean(x)),
    remote: !!j.remote,
    published: toIso(j.created_at ? j.created_at * 1000 : null),
    description: truncateDesc(stripHtml(j.description)),
  }));
}
