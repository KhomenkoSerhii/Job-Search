import { randomUUID } from 'node:crypto';
import * as db from './db.ts';
import { applyResult, errorNextCheck, jobIdsOf } from './scan-core.ts';
import { fetchSource } from './sources.ts';
import { withSourceDeadline } from './network.ts';
import type { DirectSource, Lane, ScanSource, SourceResultPayload } from './types.ts';

export const LANES: Lane[] = ['main', 'startups'];
export const TICK = { leaseSeconds: 150, budgetMs: 80000, limit: 40, concurrency: 6, sourceDeadlineMs: 25000 };
export interface LaneReport { lane: Lane; checked: number; errors: number; newJobs: number; skipped?: 'lease' | 'off' | 'full-scan' }

export const laneOf = (source: Pick<DirectSource, 'group'>): Lane => (source.group === 'startups' ? 'startups' : 'main');

export interface TickOpts {
  force?: boolean;
  now?: () => number;
  /** Time budget for starting new sources; defaults to TICK.budgetMs. */
  budgetMs?: number;
  /** Lanes to scan; defaults to all. */
  lanes?: Lane[];
  /** 'owner' ticks (manual scan) do not log idle 'off' rows. */
  source?: 'owner' | 'cron';
  /**
   * Whether this tick may work on a running full scan. Vercel ticks pass false: full scans
   * run in GitHub Actions (scripts/direct/scan.ts), so they do not use the Vercel CPU limit.
   */
  fullScans?: boolean;
}
type LaneOpts = Required<Omit<TickOpts, 'lanes'>>;

const errorText = (error: unknown) => String(error instanceof Error ? error.message : error).slice(0, 200);

/** Fetches the feed first, then looks up previous rows by the ids it produced (any source), so marks are fresh. */
async function fetchAndApply(
  lane: Lane, source: ScanSource, running: boolean, settings: Awaited<ReturnType<typeof db.getSettings>>,
  now: () => number, manual: boolean,
) {
  const [result] = await Promise.allSettled([
    source.enabled ? withSourceDeadline(() => fetchSource(source), TICK.sourceDeadlineMs) : Promise.resolve(null),
  ]);
  const ids = result.status === 'fulfilled' && result.value ? jobIdsOf(result.value.jobs) : [];
  const old = await db.oldJobs(source.id, ids);
  const applied = applyResult({
    lane, source, old, result, settings: settings.settings, fullScanRunning: running,
    queueApplications: !manual, hasApplication: () => false, now: now(), manual,
  });
  return { result, applied };
}

/** Minimal write for a source whose scan blew up locally, so it does not stay due or pending forever. */
function failurePayload(lane: Lane, source: ScanSource, running: boolean, message: string, nowMs: number): SourceResultPayload {
  const nowIso = new Date(nowMs).toISOString();
  const error = message.slice(0, 300);
  return {
    lane,
    lastScan: null,
    source: {
      id: source.id, status: 'error', error, lastChecked: nowIso, nextCheck: errorNextCheck(error, nowMs),
      count: source.count ?? null, ats: source.ats ?? null, url: source.url, baseline: !!source.baseline,
      known: source.known, fullScan: running ? 'error' : null,
    },
    upsert: [], close: [], queue: [],
  };
}

async function scanLane(lane: Lane, force: boolean, now: () => number, o: LaneOpts): Promise<LaneReport> {
  const started = now();
  const settings = await db.getSettings();
  const laneRow = await db.getLane(lane);
  const running = laneRow.fullScan?.status === 'running';
  if (running && !o.fullScans) return { lane, checked: 0, errors: 0, newJobs: 0, skipped: 'full-scan' };
  if (!settings.settings.monitoring && !force && !running) {
    if (o.source === 'owner') return { lane, checked: 0, errors: 0, newJobs: 0, skipped: 'off' };
    await db.logTick({ lane, checked: 0, errors: 0, newJobs: 0, durationMs: now() - started, note: 'off' });
    return { lane, checked: 0, errors: 0, newJobs: 0, skipped: 'off' };
  }
  const leaseId = randomUUID();
  if (!(await db.claimLease(lane, leaseId, TICK.leaseSeconds))) {
    return { lane, checked: 0, errors: 0, newJobs: 0, skipped: 'lease' };
  }
  let checked = 0;
  let errors = 0;
  let newJobs = 0;
  let failure = '';
  try {
    const sources = await db.dueSources(lane, { fullScan: running, limit: TICK.limit, now: new Date(now()) });
    let next = 0;
    const worker = async () => {
      while (next < sources.length && now() - started < o.budgetMs) {
        const source = sources[next++];
        checked++;
        try {
          const { result, applied } = await fetchAndApply(lane, source, running, settings, now, false);
          if (result.status === 'rejected') errors++;
          const { payload } = applied;
          if (payload.queue.length) {
            const existing = await db.applicationJobIds(payload.queue);
            payload.queue = payload.queue.filter((id) => !existing.has(id));
          }
          await db.applySourceResult(payload);
          // Count only after the write so a failed write does not report phantom new jobs.
          newJobs += applied.newJobs;
        } catch (error) {
          errors++;
          const message = errorText(error);
          console.error('[direct tick]', lane, source.id, message);
          await db.applySourceResult(failurePayload(lane, source, running, message, now())).catch(() => {});
        }
      }
    };
    await Promise.all(Array.from({ length: TICK.concurrency }, worker));
  } catch (error) {
    errors++;
    failure = errorText(error);
  } finally {
    await db.releaseLease(lane, leaseId).catch(() => {});
    await db.logTick({ lane, checked, errors, newJobs, durationMs: now() - started, note: [running ? 'full scan' : '', failure].filter(Boolean).join(': ') }).catch(() => {});
  }
  return { lane, checked, errors, newJobs };
}

/** Never rejects, so one failing lane cannot hide the other lane's report. */
async function runLane(lane: Lane, force: boolean, now: () => number, o: LaneOpts): Promise<LaneReport> {
  try {
    return await scanLane(lane, force, now, o);
  } catch (error) {
    console.error('[direct tick]', lane, errorText(error));
    return { lane, checked: 0, errors: 1, newJobs: 0 };
  }
}

/** One cron tick: scans both lanes in parallel, each within its own lease and the shared time budget. */
export function tick(opts: TickOpts = {}): Promise<LaneReport[]> {
  const { force = false, now = Date.now, budgetMs = TICK.budgetMs, lanes = LANES, source = 'cron', fullScans = true } = opts;
  return Promise.all(lanes.map((lane) => runLane(lane, force, now, { force, now, budgetMs, source, fullScans })));
}

export async function scanSource(sourceId: string): Promise<void> {
  if (typeof sourceId !== 'string' || !sourceId) throw new Error('Невалідне джерело');
  const source: ScanSource | null = await db.getSource(sourceId);
  if (!source) throw new Error('Джерело не знайдено');
  if (!source.enabled) throw new Error('Джерело призупинено');
  const lane = laneOf(source);
  const leaseId = randomUUID();
  if (!(await db.claimLease(lane, leaseId, TICK.leaseSeconds))) throw new Error('Перевірка вже триває');
  try {
    const settings = await db.getSettings();
    const { applied } = await fetchAndApply(lane, source, false, settings, Date.now, true);
    const { payload } = applied;
    // A manual check must not disturb full-scan progress.
    payload.source.fullScan = source.fullScan ?? null;
    await db.applySourceResult(payload);
  } finally {
    await db.releaseLease(lane, leaseId);
  }
}

export async function fullScanAction(action: 'start' | 'pause' | 'resume', lane?: Lane): Promise<void> {
  await db.fullScan(lane ?? 'main', action);
}

export function claim(): ReturnType<typeof db.claimApplication> {
  return db.claimApplication();
}
