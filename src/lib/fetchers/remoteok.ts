import type { Job } from "../types";
import { fetchJson, stripHtml, toIso, truncateDesc } from "./shared";

interface RemoteOkJob {
  position?: string;
  company?: string;
  url?: string;
  location?: string;
  date?: string;
  description?: string;
}

export async function remoteok(): Promise<Job[]> {
  const d = (await fetchJson("https://remoteok.com/api")) as RemoteOkJob[];
  return (d || [])
    .filter((j) => j && j.position)
    .map((j) => ({
      id: `remoteok:${j.url || ""}`,
      source: "remoteok" as const,
      company: j.company || "",
      title: j.position || "",
      url: j.url || "",
      locations: [j.location].filter((x): x is string => Boolean(x)),
      remote: true,
      published: toIso(j.date ?? null),
      description: truncateDesc(stripHtml(j.description)),
    }));
}
