// Turns GET /api/direct/stats into per-day series for the «Статистика» charts. Days are Kyiv days (YYYY-MM-DD).
import type { FoundRow, SourceKind, StatsReport } from "./stats.ts";

export const SOURCE_KINDS: SourceKind[] = ["startups", "dou", "ats", "sites"];
export const SOURCE_KIND_LABEL: Record<SourceKind, string> = {
  startups: "Стартапи",
  dou: "DOU",
  ats: "ATS (Greenhouse, Ashby, Lever…)",
  sites: "Сайти компаній",
};

/** Today's date in Kyiv, YYYY-MM-DD. */
export function kyivToday(now = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Kyiv", year: "numeric", month: "2-digit", day: "2-digit" }).format(now);
}

/** The last `count` days ending with `today`, oldest first. */
export function dayRange(today: string, count: number): string[] {
  const end = Date.parse(`${today}T00:00:00Z`);
  return Array.from({ length: count }, (_, i) => new Date(end - (count - 1 - i) * 86_400_000).toISOString().slice(0, 10));
}

/** "13 гру" */
export function dayLabel(day: string): string {
  return new Intl.DateTimeFormat("uk-UA", { day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${day}T00:00:00Z`)).replace(/\.$/, "");
}

export interface FoundDay { day: string; byKind: Record<SourceKind, number>; jobs: number; matches: number }

export function foundSeries(found: FoundRow[] = [], days: string[]): FoundDay[] {
  const map = new Map(days.map((day) => [day, { day, byKind: { startups: 0, dou: 0, ats: 0, sites: 0 }, jobs: 0, matches: 0 } as FoundDay]));
  for (const row of found) {
    const entry = map.get(row.day);
    if (!entry || !(row.kind in entry.byKind)) continue;
    entry.byKind[row.kind] += row.jobs;
    entry.jobs += row.jobs;
    entry.matches += row.matches;
  }
  return days.map((day) => map.get(day)!);
}

export interface CheckDay { day: string; main: number; startups: number; errors: number; ticks: number }

export function checkSeries(ticks: StatsReport["ticks"] = [], days: string[]): CheckDay[] {
  const map = new Map(days.map((day) => [day, { day, main: 0, startups: 0, errors: 0, ticks: 0 } as CheckDay]));
  for (const row of ticks) {
    const entry = map.get(row.day);
    if (!entry) continue;
    entry[row.lane] += row.checked;
    entry.errors += row.errors;
    entry.ticks += row.ticks;
  }
  return days.map((day) => map.get(day)!);
}

/** Totals over the given days, per source kind. */
export function kindTotals(found: FoundRow[] = [], days: string[]): { kind: SourceKind; jobs: number; matches: number }[] {
  const inWindow = new Set(days);
  return SOURCE_KINDS.map((kind) => {
    const rows = found.filter((row) => row.kind === kind && inWindow.has(row.day));
    return { kind, jobs: rows.reduce((sum, r) => sum + r.jobs, 0), matches: rows.reduce((sum, r) => sum + r.matches, 0) };
  });
}

/** Rounds up to 1, 2 or 5 × 10ⁿ. */
export function niceCeil(value: number): number {
  if (value <= 0) return 1;
  const step = 10 ** Math.floor(Math.log10(value));
  return [1, 2, 5, 10].map((m) => m * step).find((v) => v >= value)!;
}

/**
 * The top of the value axis. A day far above the rest (the first full scan imports every open vacancy
 * at once) would flatten every other bar, so such days are cut off at the top and labelled with their value.
 */
export function axisTop(values: number[]): number {
  const nonzero = values.filter((v) => v > 0).sort((a, b) => a - b);
  if (!nonzero.length) return 1;
  const typical = nonzero[Math.floor((nonzero.length - 1) * 0.8)];
  const limit = typical * 4;
  const max = nonzero[nonzero.length - 1];
  if (nonzero.length < 5 || max <= limit) return niceCeil(max);
  return niceCeil(Math.max(...nonzero.filter((v) => v <= limit)));
}
