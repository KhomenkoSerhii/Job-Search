// Read-only queries behind the direct-jobs MCP server (scripts/direct-mcp.mjs).
// Only job and source data leaves this module; candidate details never do.
// Imports keep explicit .ts extensions so plain Node (type stripping) can load it.
import type { Application, DirectJob, DirectState } from "./types";
import { jobFlags } from "./flags.ts";

export interface JobQuery {
  query?: string;
  kind?: "match" | "review" | "any";
  onlyNew?: boolean;
  includeViewed?: boolean;
  includeClosed?: boolean;
  remoteOnly?: boolean;
  excludeFlagged?: boolean;
  group?: "startups" | "ua"; // startups = startup boards, ua = the Ukrainian company catalog (sources without group)
  limit?: number;
}

const WORKER_STALE_MS = 300000;
const MAX_DESCRIPTION = 6000;

function summary(job: DirectJob) {
  return {
    id: job.id, company: job.company, title: job.title, url: job.url,
    remote: job.remote, locations: job.locations, score: job.match.score, kind: job.match.kind,
    isNew: job.isNew, viewed: !!job.viewed, closed: job.closed, firstSeen: job.firstSeen,
    flags: job.flags ?? jobFlags(job),
  };
}

export function searchJobs(state: DirectState, q: JobQuery) {
  const terms = (q.query ?? "").toLowerCase().split(/\s+/).filter(Boolean);
  const groups = new Map(state.sources.map((s) => [s.id, s.group]));
  const limit = Math.min(Math.max(Math.trunc(q.limit ?? 20), 1), 50);
  const found = state.jobs
    .filter((j) =>
      j.match.kind !== "skip" &&
      (!q.kind || q.kind === "any" || j.match.kind === q.kind) &&
      (q.includeClosed || !j.closed) &&
      (q.includeViewed || !j.viewed) &&
      (!q.onlyNew || j.isNew) &&
      (!q.remoteOnly || j.remote === "remote") &&
      (!q.group || (q.group === "startups") === (groups.get(j.sourceId) === "startups")) &&
      (!q.excludeFlagged || (j.flags ?? jobFlags(j)).length === 0) &&
      terms.every((t) => `${j.title} ${j.company} ${j.description} ${j.locations.join(" ")}`.toLowerCase().includes(t)))
    .sort((a, b) => b.match.score - a.match.score || Date.parse(b.firstSeen) - Date.parse(a.firstSeen));
  return { total: found.length, jobs: found.slice(0, limit).map(summary) };
}

export function jobDetails(state: DirectState, id: string) {
  const job = state.jobs.find((j) => j.id === id);
  if (!job) return null;
  return jobDetailsOf(job, state.applications.find((a) => a.jobId === id));
}

/** Same output as jobDetails, for callers that fetched one job and its application directly. */
export function jobDetailsOf(job: DirectJob, application: Application | null | undefined) {
  return {
    ...summary(job), applyUrl: job.applyUrl, published: job.published,
    description: (job.description ?? "").slice(0, MAX_DESCRIPTION), match: job.match,
    application: application ? { status: application.status, message: application.message, updatedAt: application.updatedAt } : null,
  };
}

export function monitorStatus(state: DirectState, now = Date.now()) {
  const open = state.jobs.filter((j) => !j.closed && j.match.kind !== "skip");
  const enabled = state.sources.filter((s) => s.enabled);
  return {
    jobs: {
      open: open.length,
      matches: open.filter((j) => j.match.kind === "match").length,
      new: open.filter((j) => j.isNew).length,
      unviewed: open.filter((j) => !j.viewed).length,
    },
    sources: {
      enabled: enabled.length,
      ok: enabled.filter((s) => s.status === "ok").length,
      error: enabled.filter((s) => s.status === "error").length,
    },
    lastScan: state.lastScan ?? null,
    workerAlive: !!state.workerHeartbeat && now - Date.parse(state.workerHeartbeat) < WORKER_STALE_MS,
    fullScan: state.fullScan
      ? { status: state.fullScan.status, done: Object.keys(state.fullScan.completed).length, total: state.fullScan.sourceIds.length }
      : null,
  };
}

/** Memoises an async loader for ttlMs; clear() drops the value (call after a write). */
export function ttlCache<T>(load: () => Promise<T>, ttlMs: number, now: () => number = Date.now) {
  let value: Promise<T> | null = null;
  let at = 0;
  return {
    get(): Promise<T> {
      if (!value || now() - at >= ttlMs) {
        at = now();
        const fresh = load();
        value = fresh;
        // A failed load must not be served from cache.
        fresh.catch(() => { if (value === fresh) value = null; });
      }
      return value;
    },
    clear() { value = null; },
  };
}
