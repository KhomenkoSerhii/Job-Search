import type { Job } from "../types";
import { fetchJson, stripHtml, toIso, truncateDesc } from "./shared";

interface AshbyJob {
  id: string;
  title: string;
  jobUrl?: string;
  location?: string;
  secondaryLocations?: { location: string }[];
  isRemote?: boolean;
  publishedAt?: string;
  descriptionPlain?: string;
  descriptionHtml?: string;
  compensation?: { compensationTierSummary?: string | null };
}

interface AshbyResponse {
  jobs?: AshbyJob[];
}

export async function ashby(slug: string): Promise<Job[]> {
  const d = (await fetchJson(
    `https://api.ashbyhq.com/posting-api/job-board/${slug}?includeCompensation=true`,
  )) as AshbyResponse;
  return (d.jobs || []).map((j) => {
    const url = j.jobUrl || `https://jobs.ashbyhq.com/${slug}/${j.id}`;
    return {
      id: `ashby:${url}`,
      source: "ashby",
      company: slug,
      title: j.title,
      url,
      locations: [
        j.location,
        ...(j.secondaryLocations || []).map((l) => l.location),
      ].filter((x): x is string => Boolean(x)),
      remote: !!j.isRemote,
      published: toIso(j.publishedAt ?? null),
      description: truncateDesc(j.descriptionPlain || stripHtml(j.descriptionHtml)),
      salary: j.compensation?.compensationTierSummary ?? null,
    };
  });
}
