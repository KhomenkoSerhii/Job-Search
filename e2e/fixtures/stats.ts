// GET /api/direct/stats for tests: stats.json plus 30 days of found vacancies and checks, dated relative to today (Kyiv).
import type { FoundRow, StatsReport } from "../../src/lib/direct/stats";
import { dayRange, kyivToday } from "../../src/lib/direct/stats-series";
import base from "./stats.json";

export function statsReport(today = kyivToday()): StatsReport {
  const days = dayRange(today, 30);
  const found: FoundRow[] = days.flatMap((day, i) => {
    // Day 10 is the first full scan: far above the rest, so the chart cuts it off.
    const scale = i === 10 ? 60 : 1;
    return [
      { day, kind: "startups" as const, jobs: (8 + (i % 5) * 3) * scale, matches: 2 + (i % 3) },
      { day, kind: "dou" as const, jobs: (3 + (i % 4)) * scale, matches: 1 },
      { day, kind: "ats" as const, jobs: (2 + (i % 3)) * scale, matches: i % 2 },
      { day, kind: "sites" as const, jobs: 1 + (i % 2), matches: 0 },
    ];
  });
  const ticks = days.slice(-5).flatMap((day) => [
    { day, lane: "main" as const, ticks: 140, checked: 1400, errors: 190, newJobs: 1, durationMs: 4_000_000 },
    { day, lane: "startups" as const, ticks: 170, checked: 3200, errors: 70, newJobs: 3, durationMs: 3_000_000 },
  ]);
  const runs = { total: 145, failed: 1, avgSeconds: 107, last: { at: new Date(Date.now() - 3 * 60_000).toISOString(), status: "completed", conclusion: "success" } };
  return { ...(base as StatsReport), found, ticks, runs };
}
