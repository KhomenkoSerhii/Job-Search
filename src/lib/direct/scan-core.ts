import { idFor, canonical, isDouCategoryUrl } from "./ids.ts";
import { matchJob } from "./match.ts";
import { sourceIssue } from "./issues.ts";
import { jobFlags } from "./flags.ts";
import { classifyJob } from "./classify.ts";
import type { SourceResult } from "./sources.ts";
import type { DirectJob, DirectState, Lane, OldJob, ScanSource, SnapshotJob, SourceResultPayload } from "./types.ts";

/** Feed-only rows keep a shorter description to stay within the Supabase Free database size. */
export const FEED_DESCRIPTION_MAX = 8000;
export const HTML_RECHECK_MINUTES = 720;
/** Startup boards are scanned in GitHub Actions, so their pace does not follow the Vercel-bound interval. */
export const STARTUP_RECHECK_MINUTES = 60;
/**
 * Sources whose last pass kept no job we store (no React match, no review, no
 * Feed row) are rechecked this many times less often. Almost every catalog
 * source is quiet, so this frees the 10-minute ticks for active companies.
 */
export const QUIET_FACTOR = 4;
/**
 * Part of every job fingerprint. A job whose fingerprint is unchanged and that was not
 * stored last time is skipped without running the matcher again, which is most of the
 * scan's CPU. Bump this when matching, flag or classification rules change, so the next
 * pass evaluates every job once more.
 */
export const RULES_VERSION = 1;

const iso = (ms: number) => new Date(ms).toISOString();

export function nextCheckFor(
  src: Pick<ScanSource, "ats" | "group"> & { url?: string },
  intervalMinutes: number,
  recheckMinutes: number | undefined,
  now: number,
  quiet = false,
): string {
  const base = src.group === "startups"
    ? STARTUP_RECHECK_MINUTES
    // ATS APIs and DOU category feeds are cheap, fresh lists: checked every interval.
    : src.ats || (src.url && isDouCategoryUrl(src.url)) ? intervalMinutes : HTML_RECHECK_MINUTES;
  return iso(now + Math.max(base * (quiet ? QUIET_FACTOR : 1), recheckMinutes ?? 0) * 60000);
}

export function errorNextCheck(error: string, now: number): string {
  const issue = sourceIssue(error);
  const hours = issue === "parser" || issue === "missing" ? 24 : 1;
  return iso(now + hours * 3600000);
}

/** Ids a feed will produce, so callers can look up previous rows (any source) before applyResult. */
export function jobIdsOf(raw: { url: string }[]): string[] {
  return raw.map((job) => idFor(canonical(job.url)));
}

export function applyResult(input: {
  lane: Lane;
  source: ScanSource;
  old: OldJob[];
  result: PromiseSettledResult<SourceResult | null>;
  settings: DirectState["settings"];
  fullScanRunning: boolean;
  queueApplications: boolean;
  hasApplication: (jobId: string) => boolean;
  now: number;
  manual: boolean;
}): { payload: SourceResultPayload; newJobs: number } {
  const { lane, source, old, result, settings, fullScanRunning, queueApplications, hasApplication, now, manual } = input;
  const nowIso = iso(now);
  const lastScan = manual ? null : nowIso;
  const upserted = new Map<string, DirectJob>();
  const upsert: DirectJob[] = [];
  const close: string[] = [];
  const queue: string[] = [];
  let newJobs = 0;

  const current = {
    id: source.id,
    status: source.status,
    error: source.error ?? null,
    lastChecked: source.lastChecked ?? nowIso,
    nextCheck: source.nextCheck ?? null,
    count: source.count ?? null,
    ats: source.ats ?? null,
    url: source.url,
    baseline: !!source.baseline,
    known: source.known,
  };
  const done = (sourcePart: SourceResultPayload["source"]) => ({
    payload: { lane, lastScan, source: sourcePart, upsert, close, queue },
    newJobs,
  });

  if (result.status === "fulfilled" && result.value === null) {
    return done({ ...current, fullScan: fullScanRunning ? "skipped" : source.fullScan ?? null });
  }

  if (result.status === "rejected") {
    const reason = result.reason;
    const error = String(reason instanceof Error ? reason.message : reason).slice(0, 300);
    return done({
      ...current,
      status: "error",
      error,
      lastChecked: nowIso,
      nextCheck: errorNextCheck(error, now),
      fullScan: fullScanRunning ? "error" : null,
    });
  }

  const data = result.value as SourceResult;
  const oldById = new Map(old.map((job) => [job.id, job]));
  const known: Record<string, string> = {};

  for (const raw of data.jobs) {
    const url = canonical(raw.url);
    const id = idFor(url);
    const fingerprint = idFor(`${RULES_VERSION}\n${raw.title}\n${raw.remote}\n${raw.locations.join("|")}\n${raw.description}`);
    known[id] = fingerprint;
    // A repeated id within one feed sees the earlier copy as old, so it is neither fresh nor queued twice.
    const previous: OldJob | undefined = upserted.get(id) ?? oldById.get(id);
    // Skipped last time with the same content and rules: it would be skipped again.
    if (!previous && source.known[id] === fingerprint) continue;
    const match = matchJob(raw.title, raw.description);
    const flags = jobFlags({ title: raw.title, company: source.name, description: raw.description, locations: raw.locations });
    const jobClass = classifyJob({ title: raw.title, description: raw.description, locations: raw.locations, flags });
    // Not a React match, but a remote engineering role: kept for the Feed only.
    const feedOnly = match.kind === "skip" && jobClass.role !== null && raw.remote === "remote";
    if (match.kind === "skip" && !previous && !feedOnly) continue;
    const fresh = !!source.baseline && !source.known[id] && !previous;
    upserted.set(id, {
      ...raw,
      description: match.kind === "skip" ? raw.description.slice(0, FEED_DESCRIPTION_MAX) : raw.description,
      url,
      id,
      sourceId: source.id,
      company: raw.company || source.name,
      firstSeen: previous?.firstSeen ?? nowIso,
      lastSeen: nowIso,
      updatedAt: previous && source.known[id] === fingerprint ? previous.updatedAt : nowIso,
      isNew: !!previous?.isNew || (fresh && match.kind !== "skip"),
      viewed: previous?.viewed ?? false,
      closed: false,
      match,
      flags,
      ...jobClass,
    });
    if (fresh && match.kind === "match") newJobs++;
    if (fresh && match.kind === "match" && queueApplications && settings.autoApply && !fullScanRunning && !hasApplication(id)) {
      queue.push(id);
    }
  }

  upsert.push(...upserted.values());
  const quiet = !upsert.some((job) => job.match.kind !== "skip" || (job.role ?? null) !== null);

  if (data.complete) {
    // Only this source's own jobs may be closed; rows found via another source are looked up for marks only.
    for (const job of old) if (job.sourceId === source.id && !known[job.id]) close.push(job.id);
  }

  return done({
    id: source.id,
    status: "ok",
    error: null,
    lastChecked: nowIso,
    nextCheck: nextCheckFor(source, settings.intervalMinutes, data.recheckMinutes, now, quiet),
    count: data.jobs.length,
    ats: data.ats ?? null,
    url: data.url,
    baseline: true,
    known: data.complete ? known : { ...source.known, ...known },
    fullScan: fullScanRunning ? "ok" : null,
  });
}

export function sortSnapshotJobs<T extends SnapshotJob>(jobs: T[]): T[] {
  return [...jobs].sort(
    (a, b) =>
      Number(!!a.viewed) - Number(!!b.viewed) ||
      Number(b.isNew) - Number(a.isNew) ||
      Number(b.remote === "remote") - Number(a.remote === "remote") ||
      b.match.score - a.match.score,
  );
}
