import { randomUUID } from 'node:crypto';
import * as db from './db.ts';
import { applyResult } from './scan-core.ts';
import { fetchSource } from './sources.ts';
import { withSourceDeadline } from './network.ts';
import type { DirectSource, Lane, ScanSource } from './types.ts';

export const LANES: Lane[] = ['main', 'startups'];
export const TICK = { leaseSeconds: 150, budgetMs: 80000, limit: 40, concurrency: 6, sourceDeadlineMs: 25000 };
export interface LaneReport { lane: Lane; checked: number; errors: number; newJobs: number; skipped?: 'lease' | 'off' }

export const laneOf = (source: Pick<DirectSource, 'group'>): Lane => (source.group === 'startups' ? 'startups' : 'main');

async function scanLane(lane: Lane, force: boolean, now: () => number): Promise<LaneReport> {
  const started = now();
  const settings = await db.getSettings();
  const laneRow = await db.getLane(lane);
  const running = laneRow.fullScan?.status === 'running';
  if (!settings.settings.monitoring && !force && !running) {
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
      while (next < sources.length && now() - started < TICK.budgetMs) {
        const source = sources[next++];
        checked++;
        try {
          const old = await db.oldJobs(source.id);
          const [result] = await Promise.allSettled([
            source.enabled ? withSourceDeadline(() => fetchSource(source), TICK.sourceDeadlineMs) : Promise.resolve(null),
          ]);
          if (result.status === 'rejected') errors++;
          const applied = applyResult({
            lane, source, old, result, settings: settings.settings, fullScanRunning: running,
            queueApplications: true, hasApplication: () => false, now: now(), manual: false,
          });
          const { payload } = applied;
          if (payload.queue.length) {
            const existing = await db.applicationJobIds(payload.queue);
            payload.queue = payload.queue.filter((id) => !existing.has(id));
          }
          await db.applySourceResult(payload);
          // Count only after the write so a failed write does not report phantom new jobs.
          newJobs += applied.newJobs;
        } catch {
          errors++;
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

const errorText = (error: unknown) => String(error instanceof Error ? error.message : error).slice(0, 200);

/** Never rejects, so one failing lane cannot hide the other lane's report. */
async function runLane(lane: Lane, force: boolean, now: () => number): Promise<LaneReport> {
  try {
    return await scanLane(lane, force, now);
  } catch (error) {
    return { lane, checked: 0, errors: 1, newJobs: 0 };
  }
}

/** One cron tick: scans both lanes in parallel, each within its own lease and the shared time budget. */
export function tick(opts: { force?: boolean; now?: () => number } = {}): Promise<LaneReport[]> {
  const { force = false, now = Date.now } = opts;
  return Promise.all(LANES.map((lane) => runLane(lane, force, now)));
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
    const old = await db.oldJobs(source.id);
    const [result] = await Promise.allSettled([withSourceDeadline(() => fetchSource(source), TICK.sourceDeadlineMs)]);
    const { payload } = applyResult({
      lane, source, old, result, settings: settings.settings, fullScanRunning: false,
      queueApplications: false, hasApplication: () => false, now: Date.now(), manual: true,
    });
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
