import type { Job } from "../types";
import { fetchJson, stripHtml, toIso, truncateDesc } from "./shared";

interface RemotiveJob {
  title: string;
  company_name: string;
  url: string;
  candidate_required_location?: string;
  publication_date?: string;
  description?: string;
  salary?: string;
}

interface RemotiveResponse {
  jobs?: RemotiveJob[];
}

export async function remotive(): Promise<Job[]> {
  const d = (await fetchJson(
    "https://remotive.com/api/remote-jobs?category=software-dev&limit=200",
  )) as RemotiveResponse;
  return (d.jobs || []).map((j) => ({
    id: `remotive:${j.url}`,
    source: "remotive",
    company: j.company_name,
    title: j.title,
    url: j.url,
    locations: (j.candidate_required_location || "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean),
    remote: true,
    published: toIso(j.publication_date ?? null),
    description: truncateDesc(stripHtml(j.description)),
    salary: j.salary || null,
  }));
}
