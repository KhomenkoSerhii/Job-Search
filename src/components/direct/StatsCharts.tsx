"use client";

import { useEffect, useRef, useState } from "react";
import type { SourceKind, StatsReport } from "@/lib/direct/stats";
import {
  SOURCE_KINDS, SOURCE_KIND_LABEL, axisTop, checkSeries, dayLabel, dayRange, foundSeries, kindTotals, kyivToday,
} from "@/lib/direct/stats-series";

const n = (value: number) => value.toLocaleString("uk-UA");

/** Fixed colour per source kind (validated order, see --viz-* in globals.css). */
const KIND_COLOR: Record<SourceKind, string> = {
  startups: "var(--viz-1)", dou: "var(--viz-2)", ats: "var(--viz-3)", sites: "var(--viz-4)",
};
const KIND_SHORT: Record<SourceKind, string> = { startups: "стартапи", dou: "DOU", ats: "ATS", sites: "сайти" };

export interface Series { key: string; label: string; color: string }
interface Bar { day: string; values: Record<string, number> }

const HEIGHT = 150;
const PAD = { top: 8, right: 4, bottom: 18, left: 34 };

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.round(entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return [ref, width || 480] as const;
}

/** A bar whose top corners are rounded (the data end), anchored to the baseline. */
function topRounded(x: number, y: number, w: number, h: number, r: number) {
  const radius = Math.min(r, w / 2, h);
  return `M${x},${y + h}V${y + radius}Q${x},${y} ${x + radius},${y}H${x + w - radius}Q${x + w},${y} ${x + w},${y + radius}V${y + h}Z`;
}

/** Bars per day, stacked when there are several series; days above the axis are cut off and listed under the chart. */
export function DayBars({ title, series, bars, describe }: {
  title: string;
  series: Series[];
  bars: Bar[];
  describe: (bar: Bar) => string;
}) {
  const [ref, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  const totals = bars.map((bar) => series.reduce((sum, s) => sum + (bar.values[s.key] ?? 0), 0));
  const top = axisTop(totals);
  const plotW = Math.max(width - PAD.left - PAD.right, 10);
  const plotH = HEIGHT - PAD.top - PAD.bottom;
  const band = plotW / bars.length;
  const barW = Math.max(band - 2, 1);
  const y = (value: number) => PAD.top + plotH - (Math.min(value, top) / top) * plotH;
  const shown = hover ?? bars.length - 1;
  const clipped = bars.map((bar, i) => ({ bar, total: totals[i] })).filter((b) => b.total > top);

  return (
    <figure className="min-w-0 space-y-1.5">
      <figcaption className="text-xs font-semibold">{title}</figcaption>
      {series.length > 1 && (
        <ul className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-muted-foreground" aria-label="Легенда">
          {series.map((s) => (
            <li key={s.key} className="flex items-center gap-1">
              <span aria-hidden className="inline-block size-2.5 rounded-sm" style={{ background: s.color }} />
              {s.label}
            </li>
          ))}
        </ul>
      )}
      <p className="min-h-4 text-[11px] tabular-nums text-muted-foreground" data-testid="chart-readout">
        {describe(bars[shown])}
      </p>
      <div ref={ref} className="w-full min-w-0">
        <svg
          width="100%"
          height={HEIGHT}
          role="img"
          aria-label={`${title}: ${bars.length} днів, найбільше ${n(Math.max(...totals))}. Числа по днях — у таблиці нижче.`}
          className="block touch-none select-none"
          onPointerMove={(e) => {
            const x = e.clientX - e.currentTarget.getBoundingClientRect().left - PAD.left;
            setHover(Math.max(0, Math.min(bars.length - 1, Math.floor(x / band))));
          }}
          onPointerLeave={() => setHover(null)}
        >
          {[0, top / 2, top].map((tick) => (
            <g key={tick}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(tick)} y2={y(tick)} stroke="var(--border)" strokeWidth={1} />
              <text x={PAD.left - 4} y={y(tick)} dy="0.32em" textAnchor="end" fontSize={10} fill="var(--muted)">{n(tick)}</text>
            </g>
          ))}
          {hover !== null && (
            <rect x={PAD.left + hover * band} y={PAD.top} width={band} height={plotH} fill="var(--chip)" />
          )}
          {bars.map((bar, i) => {
            const total = totals[i];
            if (!total) return null;
            const scale = total > top ? top / total : 1;
            const x = PAD.left + i * band + (band - barW) / 2;
            let base = 0;
            const parts = series.filter((s) => (bar.values[s.key] ?? 0) > 0);
            return (
              <g key={bar.day}>
                {parts.map((s, j) => {
                  const value = (bar.values[s.key] ?? 0) * scale;
                  const y0 = y(base);
                  base += value;
                  const y1 = y(base);
                  const gap = j < parts.length - 1 ? 1 : 0;
                  const h = Math.max(y0 - y1 - gap, 0.5);
                  return j === parts.length - 1
                    ? <path key={s.key} d={topRounded(x, y1, barW, h, 4)} fill={s.color} />
                    : <rect key={s.key} x={x} y={y1 + gap} width={barW} height={h} fill={s.color} />;
                })}
                {total > top && (
                  <path
                    d={`M${x - 1},${PAD.top + 9}L${x + barW + 1},${PAD.top + 5}M${x - 1},${PAD.top + 13}L${x + barW + 1},${PAD.top + 9}`}
                    stroke="var(--card)" strokeWidth={2}
                  />
                )}
              </g>
            );
          })}
          {bars.map((bar, i) => {
            if (i % 7 !== (bars.length - 1) % 7) return null;
            const last = i === bars.length - 1;
            return (
              <text
                key={bar.day}
                x={last ? PAD.left + (i + 1) * band : PAD.left + i * band + band / 2}
                y={HEIGHT - 4} textAnchor={last ? "end" : "middle"} fontSize={10} fill="var(--muted)"
              >
                {dayLabel(bar.day)}
              </text>
            );
          })}
        </svg>
      </div>
      {clipped.length > 0 && (
        <p className="text-[11px] text-muted-foreground">
          Обрізано вгорі: {clipped.map((c) => `${dayLabel(c.bar.day)} — ${n(c.total)}`).join(", ")}.
        </p>
      )}
    </figure>
  );
}

/** «Статистика», per day: vacancies found by source kind, new matches, source checks; totals per kind; a table view. */
export function StatsCharts({ report, days = 30, today = kyivToday() }: { report: StatsReport; days?: number; today?: string }) {
  const range = dayRange(today, days);
  const found = foundSeries(report.found, range);
  const checks = checkSeries(report.ticks, range);
  const totals = kindTotals(report.found, range);
  const maxKind = Math.max(...totals.map((t) => t.jobs), 1);
  const firstCheckDay = report.ticks.find((t) => range.includes(t.day))?.day;

  const kindSeries: Series[] = SOURCE_KINDS.map((kind) => ({ key: kind, label: SOURCE_KIND_LABEL[kind], color: KIND_COLOR[kind] }));
  const laneSeries: Series[] = [
    { key: "startups", label: "Стартапи", color: "var(--viz-1)" },
    { key: "main", label: "Компанії", color: "var(--viz-neutral)" },
  ];

  return (
    <div className="space-y-4">
      <div className="grid gap-x-6 gap-y-5 md:grid-cols-2">
        <DayBars
          title="Знайдено вакансій за день"
          series={kindSeries}
          bars={found.map((d) => ({ day: d.day, values: d.byKind }))}
          describe={(bar) => {
            const total = SOURCE_KINDS.reduce((sum, k) => sum + (bar.values[k] ?? 0), 0);
            const parts = SOURCE_KINDS.filter((k) => bar.values[k]).map((k) => `${KIND_SHORT[k]} ${n(bar.values[k])}`);
            return `${dayLabel(bar.day)}: ${n(total)}${parts.length ? ` (${parts.join(", ")})` : ""}`;
          }}
        />
        <DayBars
          title="Нові збіги за день"
          series={[{ key: "matches", label: "Збіги", color: "var(--viz-1)" }]}
          bars={found.map((d) => ({ day: d.day, values: { matches: d.matches } }))}
          describe={(bar) => `${dayLabel(bar.day)}: ${n(bar.values.matches)} збігів`}
        />
        <div className="space-y-1">
          <DayBars
            title="Перевірки джерел за день"
            series={laneSeries}
            bars={checks.map((d) => ({ day: d.day, values: { startups: d.startups, main: d.main } }))}
            describe={(bar) => {
              const day = checks.find((c) => c.day === bar.day)!;
              return `${dayLabel(bar.day)}: ${n(day.main + day.startups)} перевірок за ${n(day.ticks)} тіків, помилок ${n(day.errors)}`;
            }}
          />
          {firstCheckDay && firstCheckDay !== range[0] && (
            <p className="text-[11px] text-muted-foreground">Перевірки рахуються по днях з {dayLabel(firstCheckDay)}.</p>
          )}
        </div>
        <figure className="min-w-0 space-y-1.5">
          <figcaption className="text-xs font-semibold">За {days} днів за джерелами</figcaption>
          <ul className="space-y-2">
            {totals.map((t) => (
              <li key={t.kind} className="text-[11px]">
                <div className="flex justify-between gap-2">
                  <span>{SOURCE_KIND_LABEL[t.kind]}</span>
                  <span className="tabular-nums text-muted-foreground">{n(t.jobs)} вакансій · {n(t.matches)} збігів</span>
                </div>
                <div className="mt-0.5 h-2 rounded-sm" style={{ background: "var(--chip)" }}>
                  <div className="h-2 rounded-sm" style={{ width: `${(t.jobs / maxKind) * 100}%`, background: KIND_COLOR[t.kind] }} />
                </div>
              </li>
            ))}
          </ul>
        </figure>
      </div>
      <details className="text-xs">
        <summary className="cursor-pointer text-muted-foreground">Таблиця по днях</summary>
        <div className="mt-2 max-h-72 overflow-auto" tabIndex={0} role="region" aria-label="Таблиця по днях">
          <table className="w-full text-right tabular-nums">
            <caption className="sr-only">Знайдено вакансій, збіги та перевірки по днях</caption>
            <thead className="text-muted-foreground">
              <tr>
                <th scope="col" className="text-left font-medium">День</th>
                <th scope="col" className="font-medium">Знайдено</th>
                {SOURCE_KINDS.map((k) => <th key={k} scope="col" className="font-medium">{KIND_SHORT[k]}</th>)}
                <th scope="col" className="font-medium">Збіги</th>
                <th scope="col" className="font-medium">Перевірки</th>
                <th scope="col" className="font-medium">Помилки</th>
              </tr>
            </thead>
            <tbody>
              {[...found].reverse().map((d) => {
                const c = checks.find((x) => x.day === d.day)!;
                return (
                  <tr key={d.day} className="border-t" style={{ borderColor: "var(--border)" }}>
                    <th scope="row" className="text-left font-normal">{dayLabel(d.day)}</th>
                    <td>{n(d.jobs)}</td>
                    {SOURCE_KINDS.map((k) => <td key={k}>{n(d.byKind[k])}</td>)}
                    <td>{n(d.matches)}</td>
                    <td>{n(c.main + c.startups)}</td>
                    <td>{n(c.errors)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </details>
    </div>
  );
}
