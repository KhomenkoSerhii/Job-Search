import type { Job } from "../types";
import { truncateDesc, USER_AGENT, FETCH_TIMEOUT_MS } from "./shared";

interface WorkdayJobPosting {
  title: string;
  externalPath: string;
  locationsText?: string;
  postedOn?: string;
}

interface WorkdayResponse {
  jobPostings?: WorkdayJobPosting[];
  total?: number;
}

function ageDays(t: string | undefined): number | null {
  if (!t) return null;
  if (/today/i.test(t)) return 0;
  if (/yesterday/i.test(t)) return 1;
  const m = t.match(/(\d+)\+?\s*days?/i);
  return m ? Number(m[1]) : null;
}

// On the server CORS is not a problem — we fetch directly, without proxy.js.
// Slug format: tenant.wd5/SiteName
export async function workday(slug: string): Promise<Job[]> {
  const m = slug.match(/^([^.]+)\.(wd\d+)\/(.+)$/);
  if (!m) throw new Error("формат: workday:tenant.wd5/SiteName");
  const [, tenant, wd, site] = m;
  const base = `https://${tenant}.${wd}.myworkdayjobs.com`;
  const jobs: WorkdayJobPosting[] = [];
  for (let offset = 0; offset < 100; offset += 20) {
    const r = await fetch(`${base}/wday/cxs/${tenant}/${site}/jobs`, {
      method: "POST",
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
        "User-Agent": USER_AGENT,
      },
      body: JSON.stringify({
        limit: 20,
        offset,
        searchText: "",
        appliedFacets: {},
      }),
    });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const d = (await r.json()) as WorkdayResponse;
    const page = d.jobPostings || [];
    jobs.push(...page);
    if (jobs.length >= (d.total || 0) || !page.length) break;
  }
  return jobs.map((j) => {
    const age = ageDays(j.postedOn);
    const url = `${base}/en-US/${site}${j.externalPath}`;
    return {
      id: `workday:${url}`,
      source: "workday" as const,
      company: tenant,
      title: j.title,
      url,
      locations: [j.locationsText].filter((x): x is string => Boolean(x)),
      remote: /remote/i.test(`${j.locationsText || ""} ${j.title || ""}`),
      published: age === null ? null : new Date(Date.now() - age * 86400000).toISOString(),
      description: truncateDesc(""),
    };
  });
}
