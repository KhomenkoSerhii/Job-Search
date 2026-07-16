import type { Job } from "../types";
import { fetchJson, toIso, truncateDesc } from "./shared";

interface SmartRecruitersJob {
  id: string;
  name: string;
  location?: { city?: string; region?: string; country?: string; remote?: boolean | string };
  releasedDate?: string;
}

interface SmartRecruitersResponse {
  content?: SmartRecruitersJob[];
}

export async function smartrecruiters(slug: string): Promise<Job[]> {
  const d = (await fetchJson(
    `https://api.smartrecruiters.com/v1/companies/${slug}/postings?limit=100`,
  )) as SmartRecruitersResponse;
  return (d.content || []).map((j) => {
    const url = `https://jobs.smartrecruiters.com/${slug}/${j.id}`;
    return {
      id: `smartrecruiters:${url}`,
      source: "smartrecruiters",
      company: slug,
      title: j.name,
      url,
      locations: [
        j.location &&
          [j.location.city, j.location.region, j.location.country]
            .filter(Boolean)
            .join(", "),
      ].filter((x): x is string => Boolean(x)),
      remote: !!(j.location && String(j.location.remote) === "true"),
      published: toIso(j.releasedDate ?? null),
      description: truncateDesc(""),
    };
  });
}
