import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { sortSnapshotJobs } from "./scan-core.ts";
import type {
  Application,
  ApplicationStatus,
  Candidate,
  DirectJob,
  DirectSettingsRow,
  DirectSnapshot,
  FullScan,
  DirectState,
  FullScanMeta,
  FullScanProgress,
  Lane,
  LaneRow,
  OldJob,
  ScanSource,
  SnapshotJob,
  SourceResultPayload,
  TickLogEntry,
} from "./types.ts";
import type { FeedCursor, FeedJob } from "./feed.ts";
import type { InboxCounts, InboxFilter, InboxJob } from "./inbox.ts";
import type { StatsReport } from "./stats.ts";

export class DirectDbMissing extends Error {}

// PostgREST rows are untyped here (no generated Database types), so fields are read dynamically.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Row = Record<string, any>;

const PAGE = 1000;
const DAY_MS = 24 * 3600 * 1000;

let cached: SupabaseClient | null = null;

export function client(): SupabaseClient {
  if (cached) return cached;
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    throw new DirectDbMissing("Supabase не налаштовано: задай SUPABASE_URL і SUPABASE_SERVICE_ROLE_KEY");
  }
  cached = createClient(url, key, { auth: { persistSession: false } });
  return cached;
}

// Returns data typed non-null; maybeSingle() callers still test for null at runtime.
function check<T>(res: { data: T; error: { message: string } | null }): NonNullable<T> {
  if (res.error) throw new Error(res.error.message);
  return res.data as NonNullable<T>;
}

/** Postgres timestamps stay strings; never Date objects. */
function ts(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  return v instanceof Date ? v.toISOString() : String(v);
}

// ---------- row mapping ----------

const SOURCE_COLS =
  "id,name,url,ats,enabled,status,grp,dou,last_checked,next_check,error,count,baseline,known,full_scan";
const SOURCE_VIEW_COLS =
  "id,name,url,ats,enabled,status,grp,dou,last_checked,next_check,error,count,baseline,full_scan,tracked_count";
const JOB_LIGHT_COLS =
  "id,source_id,company,title,url,apply_url,locations,remote,published,first_seen,last_seen,updated_at,is_new,closed,viewed,match,flags";
// A single job: everything, with the description and the classification.
const JOB_COLS = JOB_LIGHT_COLS + ",description,role,seniority,regions,open_to_ua,salary,stack";
const APP_COLS = "id,job_id,dispatch,status,created_at,updated_at,message,fields,answers,proof";

function baseSource(row: Row) {
  const source: Row = {
    id: row.id,
    name: row.name,
    url: row.url,
    enabled: row.enabled,
    status: row.status,
    dou: row.dou ?? "",
    baseline: row.baseline,
  };
  if (row.ats !== null && row.ats !== undefined) source.ats = row.ats;
  if (row.grp) source.group = row.grp;
  const lastChecked = ts(row.last_checked);
  if (lastChecked) source.lastChecked = lastChecked;
  const nextCheck = ts(row.next_check);
  if (nextCheck) source.nextCheck = nextCheck;
  if (row.error !== null && row.error !== undefined) source.error = row.error;
  if (row.count !== null && row.count !== undefined) source.count = row.count;
  return source;
}

function toSource(row: Row): ScanSource {
  return { ...baseSource(row), known: row.known ?? {}, fullScan: row.full_scan ?? null } as ScanSource;
}

function toJob(row: Row): DirectJob {
  const job: Row = {
    id: row.id,
    sourceId: row.source_id,
    company: row.company,
    title: row.title,
    url: row.url,
    applyUrl: row.apply_url ?? "",
    locations: row.locations ?? [],
    remote: row.remote,
    published: row.published ?? null,
    firstSeen: ts(row.first_seen),
    lastSeen: ts(row.last_seen),
    updatedAt: ts(row.updated_at),
    isNew: row.is_new,
    closed: row.closed,
    viewed: row.viewed,
    match: row.match,
    flags: row.flags ?? [],
  };
  if (row.description !== undefined) job.description = row.description;
  if (row.role !== undefined) {
    Object.assign(job, {
      role: row.role ?? null, seniority: row.seniority ?? null, regions: row.regions ?? [],
      openToUa: row.open_to_ua ?? null, salary: row.salary ?? null, stack: row.stack ?? [],
    });
  }
  return job as DirectJob;
}

function toApplication(row: Row): Application {
  const app: Row = {
    id: row.id,
    jobId: row.job_id,
    dispatch: row.dispatch,
    status: row.status,
    createdAt: ts(row.created_at),
    updatedAt: ts(row.updated_at),
    message: row.message ?? "",
    answers: row.answers ?? {},
  };
  if (row.fields) app.fields = row.fields;
  if (row.proof) app.proof = row.proof;
  return app as Application;
}

function toSettingsRow(row: Row): DirectSettingsRow {
  return {
    settings: row.settings,
    candidate: { ...row.candidate, resumeName: row.resume_name ?? "" },
    workerHeartbeat: ts(row.worker_heartbeat),
    workerMode: row.worker_mode ?? null,
    lastScan: ts(row.last_scan),
    startupsRefresh: row.startups_refresh ?? null,
    totalCatalog: row.total_catalog ?? 0,
  };
}

function toLane(row: Row): LaneRow {
  return {
    lane: row.lane,
    leaseId: row.lease_id ?? null,
    leaseUntil: ts(row.lease_until),
    fullScan: row.full_scan ?? null,
  };
}

function toTick(row: Row): TickLogEntry {
  return {
    at: ts(row.at) ?? undefined,
    lane: row.lane,
    checked: row.checked,
    errors: row.errors,
    newJobs: row.new_jobs,
    durationMs: row.duration_ms,
    note: row.note ?? "",
  };
}

// ---------- paging ----------

/** Fetch every row of a query, 1000 at a time (the Supabase per-request cap). */
async function pageAll(build: (from: number, to: number) => PromiseLike<{ data: Row[] | null; error: { message: string } | null }>): Promise<Row[]> {
  const out: Row[] = [];
  for (let from = 0; ; from += PAGE) {
    const rows = check(await build(from, from + PAGE - 1)) ?? [];
    out.push(...rows);
    if (rows.length < PAGE) break;
  }
  return out;
}

function chunks<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

// ---------- settings / lanes / leases ----------

export async function getSettings(): Promise<DirectSettingsRow> {
  const row = check(await client().from("direct_settings").select("*").eq("id", 1).single());
  return toSettingsRow(row);
}

export async function getLane(lane: Lane): Promise<LaneRow> {
  const row = check(await client().from("direct_lanes").select("*").eq("lane", lane).single());
  return toLane(row);
}

export async function claimLease(lane: Lane, leaseId: string, seconds: number): Promise<boolean> {
  const res = check(await client().rpc("direct_claim_lease", { p_lane: lane, p_lease: leaseId, p_seconds: seconds }));
  return res === true;
}

export async function releaseLease(lane: Lane, leaseId: string): Promise<void> {
  check(await client().rpc("direct_release_lease", { p_lane: lane, p_lease: leaseId }));
}

// ---------- sources ----------

// Narrow structural view of the postgrest builder: the real generics are too deep for tsc here.
interface SourceQuery extends PromiseLike<{ data: Row[]; error: { message: string } | null }> {
  is(column: string, value: null): SourceQuery;
  eq(column: string, value: string | boolean): SourceQuery;
  neq(column: string, value: string): SourceQuery;
  or(filter: string): SourceQuery;
  order(column: string, opts?: { ascending?: boolean; nullsFirst?: boolean }): SourceQuery;
  limit(count: number): SourceQuery;
}
function laneFilter(q: SourceQuery, lane: Lane): SourceQuery {
  return lane === "main" ? q.is("grp", null) : q.eq("grp", "startups");
}
function sourcesFor(lane: Lane): SourceQuery {
  return laneFilter(client().from("direct_sources").select(SOURCE_COLS) as unknown as SourceQuery, lane);
}

export async function dueSources(
  lane: Lane,
  opts: { fullScan: boolean; limit: number; now: Date },
): Promise<ScanSource[]> {
  if (opts.fullScan) {
    const q = sourcesFor(lane)
      .eq("full_scan", "pending")
      .order("id")
      .limit(opts.limit);
    return (check(await q) as Row[]).map(toSource);
  }
  const iso = opts.now.toISOString();
  const due = () =>
    sourcesFor(lane)
      .eq("enabled", true)
      .or(`next_check.is.null,next_check.lte.${iso}`)
      .order("next_check", { ascending: true, nullsFirst: true });
  // Working sources get 80% of the batch so failing ones cannot starve them.
  const workingLimit = Math.max(1, Math.floor(opts.limit * 0.8));
  const working = check<Row[]>(await due().or("baseline.eq.true,status.eq.ok").limit(workingLimit));
  const rest = opts.limit - working.length;
  const failing = rest > 0 ? check<Row[]>(await due().eq("baseline", false).neq("status", "ok").limit(rest)) : [];
  return [...working, ...failing].map(toSource);
}

export async function getSource(id: string): Promise<ScanSource | null> {
  const row = check(await client().from("direct_sources").select(SOURCE_COLS).eq("id", id).maybeSingle());
  return row ? toSource(row) : null;
}

const OLD_COLS = "id,source_id,first_seen,updated_at,is_new,viewed";
function toOld(r: Row): OldJob {
  return {
    id: r.id,
    sourceId: r.source_id,
    firstSeen: ts(r.first_seen) as string,
    updatedAt: ts(r.updated_at) as string,
    isNew: r.is_new,
    viewed: r.viewed,
  };
}

/** Jobs owned by the source plus any job with one of `ids` (a URL may already belong to another source). */
export async function oldJobs(sourceId: string, ids: string[] = []): Promise<OldJob[]> {
  const own = await pageAll((from, to) =>
    client().from("direct_jobs").select(OLD_COLS).eq("source_id", sourceId).order("id").range(from, to),
  );
  const byId = new Map<string, OldJob>(own.map((r) => [r.id as string, toOld(r)]));
  const rest = [...new Set(ids)].filter((id) => !byId.has(id));
  for (const part of chunks(rest, 200)) {
    const rows = check(await client().from("direct_jobs").select(OLD_COLS).in("id", part));
    for (const r of rows ?? []) byId.set(r.id, toOld(r));
  }
  return [...byId.values()];
}

export async function getApplicationByJob(jobId: string): Promise<Application | null> {
  const row = check(await client().from("direct_applications").select(APP_COLS).eq("job_id", jobId).maybeSingle());
  return row ? toApplication(row) : null;
}

export async function applicationJobIds(jobIds: string[]): Promise<Set<string>> {
  const found = new Set<string>();
  for (const part of chunks(jobIds, 200)) {
    const rows = check(await client().from("direct_applications").select("job_id").in("job_id", part));
    for (const r of rows ?? []) found.add(r.job_id);
  }
  return found;
}

export async function applySourceResult(payload: SourceResultPayload): Promise<void> {
  check(await client().rpc("direct_apply_source_result", { p: payload }));
}

export async function logTick(entry: TickLogEntry): Promise<void> {
  check(await client().rpc("direct_log_tick", { p: entry }));
}

export async function revision(): Promise<number> {
  return Number(check(await client().rpc("direct_revision")));
}

/** Cheap poll payload: the change counter plus the two live fields that do not bump it. */
export async function version(): Promise<{ revision: number; workerHeartbeat: string | null; lastScan: string | null }> {
  // client() first: when Supabase is not configured it throws here, before revision() starts
  // a promise that nothing would await.
  const db = client();
  const [rev, row] = await Promise.all([
    revision(),
    db.from("direct_settings").select("worker_heartbeat,last_scan").eq("id", 1).single().then(check),
  ]);
  return { revision: rev, workerHeartbeat: ts(row.worker_heartbeat), lastScan: ts(row.last_scan) };
}

/**
 * Starts or resumes a guest visit under these keys (migration 0016): returns when it started, in
 * ms. A visit started earlier within the last day keeps its start, so the guest gets no new time.
 */
export async function guestStart(keys: string[]): Promise<number> {
  const started = check(await client().rpc("direct_guest_start", { p_keys: keys })) as unknown as string;
  return Date.parse(started);
}

/** The «Статистика» numbers: counters now plus the last `days` days of snapshots and tick sums. */
export async function statsReport(days = 90): Promise<StatsReport> {
  return check(await client().rpc("direct_stats_report", { p_days: days })) as StatsReport;
}

// ---------- snapshot ----------

export async function snapshot(): Promise<DirectSnapshot> {
  const db = client();
  const since = new Date(Date.now() - 30 * DAY_MS).toISOString();
  const [settingsRow, laneRows, rev, tickRows, sourceRows, jobRows, appRows, progressRows] = await Promise.all([
    db.from("direct_settings").select("*").eq("id", 1).single().then(check),
    db.from("direct_lanes").select("*").then(check),
    revision(),
    db.from("direct_tick_log").select("*").order("id", { ascending: false }).limit(10).then(check),
    pageAll((from, to) => db.from("direct_sources_view").select(SOURCE_VIEW_COLS).order("id").range(from, to)),
    pageAll((from, to) =>
      db
        .from("direct_jobs")
        .select(JOB_LIGHT_COLS)
        .neq("match_kind", "skip")
        .or(`closed.eq.false,last_seen.gte.${since}`)
        .order("id")
        .range(from, to),
    ),
    pageAll((from, to) => db.from("direct_applications").select(APP_COLS).order("id").range(from, to)),
    db.from("direct_full_scan_progress").select("*").then(check),
  ]);
  const lanes: Record<Lane, FullScanMeta | null> = { main: null, startups: null };
  for (const r of laneRows as Row[]) {
    if (r.lane === "main" || r.lane === "startups") lanes[r.lane as Lane] = r.full_scan ?? null;
  }
  const progress: Record<Lane, FullScanProgress | null> = { main: null, startups: null };
  for (const r of progressRows as Row[]) {
    if ((r.lane === "main" || r.lane === "startups") && r.total > 0) {
      progress[r.lane as Lane] = { total: r.total, pending: r.pending, ok: r.ok, error: r.error, skipped: r.skipped };
    }
  }
  const jobs = jobRows.map(toJob) as SnapshotJob[];
  return {
    ...toSettingsRow(settingsRow),
    sources: sourceRows.map((r) => ({ ...baseSource(r), trackedCount: r.tracked_count ?? 0 })) as DirectSnapshot["sources"],
    jobs: sortSnapshotJobs(jobs),
    applications: appRows.map(toApplication),
    lanes,
    progress,
    ticks: (tickRows as Row[]).map(toTick),
    revision: rev,
  };
}

export async function getJob(id: string): Promise<DirectJob | null> {
  const row = check(await client().from("direct_jobs").select(JOB_COLS).eq("id", id).maybeSingle());
  return row ? toJob(row) : null;
}

/** The job stored under this vacancy URL (Board cards added before they kept the job id). */
export async function getJobByUrl(url: string): Promise<DirectJob | null> {
  const rows = check(await client().from("direct_jobs").select(JOB_COLS).eq("url", url).limit(1)) as Row[];
  return rows[0] ? toJob(rows[0]) : null;
}

/** ilike wildcards in user text are matched literally. */
function escapeLike(q: string): string {
  return q.replace(/[\\%_]/g, (c) => `\\${c}`);
}

function toListJob(row: Row): Omit<FeedJob, "role"> {
  return {
    id: row.id,
    sourceId: row.source_id,
    company: row.company,
    title: row.title,
    url: row.url,
    applyUrl: row.apply_url ?? "",
    locations: row.locations ?? [],
    published: row.published ?? null,
    firstSeen: ts(row.first_seen) ?? "",
    postedAt: ts(row.posted_at),
    seniority: row.seniority ?? null,
    regions: row.regions ?? [],
    openToUa: row.open_to_ua ?? null,
    salary: row.salary ?? null,
    stack: row.stack ?? [],
    flags: row.flags ?? [],
  };
}

/** One page of an Inbox segment (no descriptions), newest first by the chosen date, with the counts of all segments. */
export async function inbox(filter: InboxFilter, cursor: FeedCursor | null, limit: number): Promise<{ jobs: InboxJob[]; counts: InboxCounts }> {
  const res = check(
    await client().rpc("direct_inbox", {
      p_filter: { ...filter, q: escapeLike(filter.q) },
      p_cursor: cursor,
      p_limit: limit,
    }),
  ) as { counts: InboxCounts; jobs: Row[] };
  return {
    counts: res.counts,
    jobs: res.jobs.map((row) => ({
      ...toListJob(row),
      role: row.role ?? null,
      remote: row.remote,
      viewed: row.viewed,
      matchKind: row.match_kind,
      score: row.match_kind === "skip" || row.score == null ? null : Number(row.score),
    })),
  };
}

export async function setViewed(jobId: string, viewed: boolean): Promise<void> {
  check(await client().from("direct_jobs").update({ viewed }).eq("id", jobId));
}

export async function updateSettings(patch: Partial<DirectState["settings"]>): Promise<void> {
  const current = (await getSettings()).settings;
  check(await client().from("direct_settings").update({ settings: { ...current, ...patch } }).eq("id", 1));
}

export async function updateCandidate(patch: Partial<Candidate>): Promise<void> {
  const row = check(await client().from("direct_settings").select("candidate").eq("id", 1).single());
  // resumeName lives in its own column, set only by uploadResume.
  const rest = { ...patch };
  delete rest.resumeName;
  check(await client().from("direct_settings").update({ candidate: { ...row.candidate, ...rest } }).eq("id", 1));
}

export async function setSourceEnabled(id: string, enabled: boolean): Promise<void> {
  check(await client().from("direct_sources").update({ enabled }).eq("id", id));
}

export async function prepareApplication(jobId: string, dispatch: boolean): Promise<void> {
  const db = client();
  const now = new Date().toISOString();
  const existing = check(await db.from("direct_applications").select("id,status").eq("job_id", jobId).maybeSingle());
  if (existing) {
    if (!["ready", "needs_input", "cancelled"].includes(existing.status)) {
      throw new Error("Заявка вже обробляється або надіслана");
    }
    check(
      await db
        .from("direct_applications")
        .update({ status: "queued", dispatch, updated_at: now, message: "У черзі на перевірку форми" })
        .eq("id", existing.id),
    );
    return;
  }
  const job = check(await db.from("direct_jobs").select("id,closed").eq("id", jobId).maybeSingle());
  if (!job || job.closed) throw new Error("Вакансія недоступна");
  check(
    await db.from("direct_applications").insert({
      id: "app-" + jobId,
      job_id: jobId,
      dispatch,
      status: "queued",
      message: "У черзі на перевірку форми",
    }),
  );
}

export async function cancelApplication(id: string): Promise<void> {
  const rows = check(
    await client()
      .from("direct_applications")
      .update({ status: "cancelled", message: "Скасовано", updated_at: new Date().toISOString() })
      .eq("id", id)
      .in("status", ["queued", "ready", "needs_input"])
      .select("id"),
  );
  if (!rows || rows.length === 0) throw new Error("Неможливо скасувати на цьому етапі");
}

export async function deleteApplication(id: string): Promise<void> {
  const rows = check(
    await client()
      .from("direct_applications")
      .delete()
      .eq("id", id)
      .not("status", "in", "(processing,submitting)")
      .select("id"),
  );
  if (!rows || rows.length === 0) throw new Error("Заявку зараз обробляє worker — спершу дочекайся або скасуй");
}

export async function saveAnswers(id: string, answers: Record<string, string>): Promise<void> {
  const db = client();
  const app = check(await db.from("direct_applications").select("status,answers").eq("id", id).maybeSingle());
  if (!app || app.status !== "needs_input") throw new Error("Заявка не очікує відповідей");
  const merged: Record<string, string> = { ...(app.answers ?? {}) };
  for (const [key, value] of Object.entries(answers)) {
    if (key.length > 300 || /^(__proto__|constructor|prototype)$/.test(key)) continue;
    merged[key] = String(value).slice(0, 3000);
  }
  check(
    await db
      .from("direct_applications")
      .update({ answers: merged, updated_at: new Date().toISOString() })
      .eq("id", id)
      .eq("status", "needs_input"),
  );
}

function fromStatesFor(status: ApplicationStatus): ApplicationStatus[] {
  switch (status) {
    case "ready":
    case "submitting":
    case "cancelled":
      return ["processing"];
    case "needs_input":
      return ["processing", "submitting"];
    case "submitted":
    case "uncertain":
      return ["submitting"];
    default:
      return [];
  }
}

export async function applyWorkerResult(
  id: string,
  status: ApplicationStatus,
  message: string,
  fields?: string[],
  proof?: string,
): Promise<void> {
  const from = fromStatesFor(status);
  if (from.length === 0) throw new Error("Невалідний перехід стану заявки");
  const patch: Row = { status, message, updated_at: new Date().toISOString() };
  if (fields !== undefined) patch.fields = fields;
  if (proof !== undefined) patch.proof = proof;
  const rows = check(await client().from("direct_applications").update(patch).eq("id", id).in("status", from).select("id"));
  if (!rows || rows.length === 0) throw new Error("Невалідний перехід стану заявки");
}

export async function claimApplication(): Promise<{ application: Application; job: DirectJob; candidate: Candidate } | null> {
  const res = check(await client().rpc("direct_claim_application"));
  return res ?? null;
}

export async function fullScan(lane: Lane, action: "start" | "pause" | "resume"): Promise<void> {
  check(await client().rpc("direct_full_scan", { p_lane: lane, p_action: action }));
}

export async function setStartupsRefresh(value: DirectState["startupsRefresh"]): Promise<void> {
  check(await client().from("direct_settings").update({ startups_refresh: value ?? null }).eq("id", 1));
}

export async function upsertStartups(entries: { id: string; name: string; ats: string; url: string }[]): Promise<number> {
  const db = client();
  // Only these columns are written, so known/baseline/status of existing rows are preserved.
  const rows = entries.map((e) => ({ id: e.id, name: e.name, url: e.url, ats: e.ats, grp: "startups", enabled: true }));
  for (const part of chunks(rows, 500)) {
    check(await db.from("direct_sources").upsert(part, { onConflict: "id", ignoreDuplicates: false }));
  }
  const keep = new Set(entries.map((e) => e.id));
  const existing = await pageAll((from, to) =>
    db.from("direct_sources").select("id").eq("grp", "startups").order("id").range(from, to),
  );
  const stale = existing.map((r) => r.id as string).filter((id) => !keep.has(id));
  for (const part of chunks(stale, 100)) {
    check(await db.from("direct_sources").update({ enabled: false }).in("id", part));
  }
  return entries.length;
}

export async function uploadResume(name: string, pdf: Uint8Array): Promise<void> {
  const db = client();
  const up = await db.storage.from("direct").upload("resume.pdf", pdf, { contentType: "application/pdf", upsert: true });
  if (up.error) throw new Error(up.error.message);
  check(await db.from("direct_settings").update({ resume_name: name }).eq("id", 1));
}

export async function resumeSignedUrl(seconds: number): Promise<string> {
  const res = await client().storage.from("direct").createSignedUrl("resume.pdf", seconds);
  if (res.error) throw new Error(res.error.message);
  return res.data.signedUrl;
}

/** Full state for the MCP bridge: descriptions included, candidate personal data blanked. */
export async function loadStateForMcp(opts: { withDescriptions?: boolean } = {}): Promise<DirectState> {
  const jobCols = opts.withDescriptions === false ? JOB_LIGHT_COLS : JOB_COLS;
  const db = client();
  const [settingsRow, sourceRows, jobRows, appRows, laneRows, rawSettings] = await Promise.all([
    getSettings(),
    pageAll((from, to) => db.from("direct_sources_view").select(SOURCE_VIEW_COLS).order("id").range(from, to)),
    pageAll((from, to) => db.from("direct_jobs").select(jobCols).neq("match_kind", "skip").order("id").range(from, to)),
    pageAll((from, to) => db.from("direct_applications").select(APP_COLS).order("id").range(from, to)),
    db.from("direct_lanes").select("*").then(check),
    db.from("direct_settings").select("worker_mode").eq("id", 1).single().then(check),
  ]);
  // Legacy FullScan shape: sourceIds and completed come from the per-source full_scan column.
  const legacyScan = (lane: Lane): FullScan | undefined => {
    const meta = (laneRows as Row[]).find((r) => r.lane === lane)?.full_scan;
    if (!meta) return undefined;
    const scoped = sourceRows.filter((r) => (lane === "main" ? !r.grp : r.grp === "startups") && r.full_scan);
    const completed: FullScan["completed"] = {};
    for (const r of scoped) {
      if (r.full_scan !== "pending") completed[r.id] = r.full_scan;
    }
    return {
      id: meta.id,
      status: meta.status,
      startedAt: meta.startedAt,
      ...(meta.finishedAt ? { finishedAt: meta.finishedAt } : {}),
      sourceIds: scoped.map((r) => r.id as string),
      completed,
    };
  };
  const mainScan = legacyScan("main");
  const startupsFull = legacyScan("startups");
  return {
    version: 1,
    sources: sourceRows.map((r) => ({ ...baseSource(r), known: {} })) as DirectState["sources"],
    jobs: jobRows.map(toJob),
    applications: appRows.map(toApplication),
    settings: settingsRow.settings,
    candidate: { name: "", email: "", phone: "", linkedin: "", github: "", location: "", resumeName: "" },
    workerHeartbeat: settingsRow.workerHeartbeat ?? undefined,
    lastScan: settingsRow.lastScan ?? undefined,
    startupsRefresh: settingsRow.startupsRefresh ?? undefined,
    totalCatalog: settingsRow.totalCatalog,
    workerMode: rawSettings.worker_mode ?? undefined,
    ...(mainScan ? { fullScan: mainScan } : {}),
    ...(startupsFull ? { startupsScan: { fullScan: startupsFull } } : {}),
  } as DirectState;
}
