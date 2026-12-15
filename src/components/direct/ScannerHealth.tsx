"use client";

import { useEffect, useState } from "react";
import { StatTiles } from "@/components/layout/StatTiles";
import type { StatsReport, TickSums } from "@/lib/direct/stats";
import { checkSeries, dayLabel, dayRange, kyivToday } from "@/lib/direct/stats-series";
import { DayBars } from "./StatsCharts";

const n = (value: number) => value.toLocaleString("uk-UA");
const percent = (part: number, whole: number) => (whole ? `${Math.round((part / whole) * 100)}%` : "—");

/** "1 хв 47 с", "40 с" */
export function duration(seconds: number | null | undefined): string {
  if (seconds == null) return "—";
  const s = Math.round(seconds);
  return s >= 60 ? `${Math.floor(s / 60)} хв ${s % 60} с` : `${s} с`;
}

/** "щойно", "3 хв тому", "2 год тому" */
export function ago(iso: string, now: number): string {
  const minutes = Math.max(0, Math.floor((now - Date.parse(iso)) / 60_000));
  if (minutes < 1) return "щойно";
  return minutes < 60 ? `${minutes} хв тому` : `${Math.floor(minutes / 60)} год тому`;
}

const avgTick = (t: TickSums | undefined) => (t?.ticks ? duration(t.durationMs / t.ticks / 1000) : "—");
/** A run every 10 minutes: no new run for 30 minutes means the schedule stopped. */
const STALE_MS = 30 * 60_000;

/** The current time, refreshed every minute (for "3 хв тому"). */
function useNow(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** «Сканер»: GitHub runs of the last day, overdue sources, today's error share and tick length, errors per day. */
export function ScannerHealth({ report, days = 30, today = kyivToday() }: { report: StatsReport; days?: number; today?: string }) {
  const now = useNow();
  const { runs, runsError } = report;
  const lanes = report.now.today;
  const range = dayRange(today, days);
  const checks = checkSeries(report.ticks, range);
  const errorsByLane = new Map((report.ticks ?? []).map((t) => [`${t.day}|${t.lane}`, t]));
  const last = runs?.last;
  const lastText = !last ? "—" : last.status === "completed" ? ago(last.at, now) : "іде зараз";
  const lastWarn = !!last && now - Date.parse(last.at) > STALE_MS;

  return (
    <div className="space-y-4">
      <StatTiles items={[
        { value: runs ? `${n(runs.total - runs.failed)} з ${n(runs.total)}` : "—", label: "запусків GitHub за добу успішні", tone: !runs ? "default" : runs.failed ? "warn" : "ok" },
        { value: lastText, label: last?.conclusion === "failure" ? "останній запуск — з помилкою" : "останній запуск", tone: lastWarn || last?.conclusion === "failure" ? "warn" : "default" },
        { value: duration(runs?.avgSeconds), label: "середній запуск" },
        { value: n(report.now.sources.overdue), label: "джерел прострочено понад годину", tone: report.now.sources.overdue ? "warn" : "ok" },
        { value: percent(lanes.main?.errors ?? 0, lanes.main?.checked ?? 0), label: "помилок сьогодні: компанії" },
        { value: percent(lanes.startups?.errors ?? 0, lanes.startups?.checked ?? 0), label: "помилок сьогодні: стартапи" },
        { value: avgTick(lanes.main), label: "середній тік: компанії" },
        { value: avgTick(lanes.startups), label: "середній тік: стартапи" },
      ]} />
      {runsError && <p role="status" className="text-xs text-(--muted)">Запуски GitHub недоступні: {runsError}</p>}
      <DayBars
        title="Помилки перевірок за день"
        series={[
          { key: "startups", label: "Стартапи", color: "var(--viz-1)" },
          { key: "main", label: "Компанії", color: "var(--viz-neutral)" },
        ]}
        bars={checks.map((d) => ({
          day: d.day,
          values: { startups: errorsByLane.get(`${d.day}|startups`)?.errors ?? 0, main: errorsByLane.get(`${d.day}|main`)?.errors ?? 0 },
        }))}
        describe={(bar) => {
          const day = checks.find((c) => c.day === bar.day)!;
          const lane = (key: "main" | "startups", label: string) => `${label} ${n(bar.values[key])} (${percent(bar.values[key], day[key])})`;
          return `${dayLabel(bar.day)}: помилок ${n(day.errors)} з ${n(day.main + day.startups)} перевірок; ${lane("main", "компанії")}, ${lane("startups", "стартапи")}`;
        }}
      />
      <p className="text-[11px] text-muted-foreground">
        Помилка — джерело не вдалося прочитати під час перевірки; те саме джерело рахується щоразу, коли його перевіряють. Причини помилок зараз — у блоці вище.
      </p>
    </div>
  );
}
