import { jobFlags } from "./flags";
import type { SnapshotJob } from "./types";
export interface JobFilter { query?: string; showReview?: boolean; onlyNew?: boolean; onlyRemote?: boolean; hideFlagged?: boolean; uaEuOnly?: boolean }
/** Ids of startup sources: their jobs live in the «Стартапи» tab, not in «Прямі вакансії». */
export const startupIds = (sources: {id: string; group?: string}[]) => new Set(sources.filter(s => s.group === "startups").map(s => s.id));
export const filterJobs = <T extends SnapshotJob>(jobs: T[], f: JobFilter) => {
  const q = (f.query ?? "").toLowerCase();
  return jobs.filter(j => !j.closed && (f.showReview || j.match.kind === "match") && (!f.onlyNew || j.isNew) && (!f.onlyRemote || j.remote === "remote")
    && (!f.hideFlagged || jobFlags(j).length === 0) && (!f.uaEuOnly || !jobFlags(j).some(x => x.kind === "location"))
    && `${j.title} ${j.company} ${j.match.technologies.join(" ")}`.toLowerCase().includes(q));
};
