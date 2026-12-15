// «Статистика» dashboard: the shape of GET /api/direct/stats (SQL: direct_stats_report, migration 0017).
import type { ScanRuns } from "./github.ts";
import type { Lane } from "./types.ts";

export interface StatsCounters {
  sources: { total: number; enabled: number; ok: number; error: number; pending: number; startups: number; overdue: number; active30d: number };
  jobs: {
    open: number; found1d: number; found7d: number; found30d: number;
    matches: number; matches1d: number; matches7d: number; reviews: number; aiNative: number; openToUa: number; viewed: number;
  };
  /** Today's scan ticks per lane (Kyiv day). */
  today: Partial<Record<Lane, TickSums>>;
}
export interface TickSums { ticks: number; checked: number; errors: number; newJobs: number; durationMs: number }
export interface StatsReport {
  now: StatsCounters;
  /** One snapshot per Kyiv day, oldest first; history starts with the first snapshot. */
  days: { day: string; takenAt: string; stats: StatsCounters }[];
  ticks: (TickSums & { day: string; lane: Lane })[];
  /** Vacancies by the Kyiv day they were first seen and the kind of source (migration 0019). */
  found?: FoundRow[];
  /** The scan workflow on GitHub over the last day; null when GitHub did not answer (runsError says why). */
  runs?: ScanRuns | null;
  runsError?: string;
}
export type SourceKind = "startups" | "dou" | "ats" | "sites";
export interface FoundRow { day: string; kind: SourceKind; jobs: number; matches: number }
