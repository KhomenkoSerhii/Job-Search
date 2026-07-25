import type { Job } from "../types";
import { fetchJson, truncateDesc } from "./shared";

interface BambooHrJob {
  id: string;
  jobOpeningName?: string;
  location?: { city?: string; state?: string };
  isRemote?: boolean;
}

interface BambooHrResponse {
  result?: BambooHrJob[];
}

// On the server CORS is not a problem — we fetch directly, without proxy.js.
export async function bamboohr(slug: string): Promise<Job[]> {
  const d = (await fetchJson(
    `https://${slug}.bamboohr.com/careers/list`,
  )) as BambooHrResponse;
  return (d.result || []).map((j) => {
    const url = `https://${slug}.bamboohr.com/careers/${j.id}`;
    return {
      id: `bamboohr:${url}`,
      source: "bamboohr",
      company: slug,
      title: (j.jobOpeningName || "").trim(),
      url,
      locations: [
        j.location && [j.location.city, j.location.state].filter(Boolean).join(", "),
      ].filter((x): x is string => Boolean(x)),
      remote: !!j.isRemote || /remote/i.test(j.location?.city || ""),
      published: null, // BambooHR не віддає дату публікації
      description: truncateDesc(""),
    };
  });
}
