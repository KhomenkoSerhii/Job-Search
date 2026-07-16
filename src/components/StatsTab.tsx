"use client";

import { useMemo } from "react";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useI18n } from "@/hooks/useI18n";
import type { Job, JobStatus, StatusMap } from "@/lib/types";

// Same localStorage keys JobsTab.tsx uses for statuses / cached jobs — kept
// as literal strings here to avoid a cross-component import; the shared
// useLocalStorage pub/sub means this tab live-updates on JobsTab writes.
const KEY_STATUS = "jobSearchBuilder.status.v1";
const KEY_CACHE = "jobSearchBuilder.cache.v1";

const STATUS_TILE_DEFS: { status: JobStatus; emoji: string; labelKey: string }[] = [
  { status: "star", emoji: "⭐", labelKey: "stats.tile.star" },
  { status: "applied", emoji: "📨", labelKey: "stats.tile.applied" },
  { status: "screening", emoji: "📞", labelKey: "stats.tile.screening" },
  { status: "interview", emoji: "🎤", labelKey: "stats.tile.interview" },
  { status: "offer", emoji: "🏆", labelKey: "stats.tile.offer" },
  { status: "rejected", emoji: "❌", labelKey: "stats.tile.rejected" },
];

const FUNNEL_STAGE_DEFS: { status: JobStatus; labelKey: string }[] = [
  { status: "applied", labelKey: "stats.funnel.applied" },
  { status: "screening", labelKey: "stats.funnel.screening" },
  { status: "interview", labelKey: "stats.funnel.interview" },
  { status: "offer", labelKey: "stats.funnel.offer" },
];

const ACTIVE_STATUSES: JobStatus[] = ["applied", "screening", "interview"];

function isoWeekKey(ts: number): string {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  // Move to the Thursday of this ISO week for stable week numbering.
  d.setDate(d.getDate() + 3 - ((d.getDay() + 6) % 7));
  const week1 = new Date(d.getFullYear(), 0, 4);
  const weekNo =
    1 +
    Math.round(
      ((d.getTime() - week1.getTime()) / 86400000 - 3 + ((week1.getDay() + 6) % 7)) / 7,
    );
  return `${d.getFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

function last8WeekKeys(): string[] {
  const keys: string[] = [];
  const now = Date.now();
  for (let i = 7; i >= 0; i--) {
    keys.push(isoWeekKey(now - i * 7 * 86400000));
  }
  return keys;
}

function fmtDate(ts: number, locale: string): string {
  return new Date(ts).toLocaleDateString(locale);
}

export function StatsTab() {
  const { t, lang } = useI18n();
  const locale = lang === "uk" ? "uk" : "en-GB";
  const [statusMap] = useLocalStorage<StatusMap>(KEY_STATUS, {});
  const [cache] = useLocalStorage<{ ts: number; jobs: Job[] } | null>(KEY_CACHE, null);

  const jobsByUrl = useMemo(() => {
    const map = new Map<string, Job>();
    (cache?.jobs || []).forEach((j) => map.set(j.url, j));
    return map;
  }, [cache]);

  const entries = useMemo(() => Object.entries(statusMap), [statusMap]);

  const tileCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    entries.forEach(([, entry]) => {
      counts[entry.status] = (counts[entry.status] || 0) + 1;
    });
    return counts;
  }, [entries]);

  const weekKeys = useMemo(() => last8WeekKeys(), []);

  const weeklyCounts = useMemo(() => {
    const perWeek: Record<string, number> = {};
    entries.forEach(([, entry]) => {
      if (!["applied", "screening", "interview", "offer", "rejected"].includes(entry.status))
        return;
      const key = isoWeekKey(entry.ts);
      perWeek[key] = (perWeek[key] || 0) + 1;
    });
    return weekKeys.map((k) => perWeek[k] || 0);
  }, [entries, weekKeys]);

  const maxWeekly = Math.max(1, ...weeklyCounts);

  const funnelCounts = useMemo(() => {
    return FUNNEL_STAGE_DEFS.map((stage, i) => {
      const laterStatuses = FUNNEL_STAGE_DEFS.slice(i).map((s) => s.status);
      const count = entries.filter(([, e]) => laterStatuses.includes(e.status)).length;
      return { ...stage, count };
    });
  }, [entries]);

  const activePipeline = useMemo(() => {
    return entries
      .filter(([, e]) => ACTIVE_STATUSES.includes(e.status))
      .map(([url, e]) => ({ url, entry: e, job: jobsByUrl.get(url) }))
      .sort((a, b) => b.entry.ts - a.entry.ts);
  }, [entries, jobsByUrl]);

  return (
    <div>
      <div className="mb-4.5 rounded-[14px] border border-(--border) bg-(--card) p-4.5 pb-5">
        <h2 className="mb-3.5 text-[13px] font-semibold tracking-wide text-(--muted) uppercase">
          {t("stats.statusesTitle")}
        </h2>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(120px,1fr))] gap-2.5">
          {STATUS_TILE_DEFS.map((tile) => (
            <div
              key={tile.status}
              className="rounded-[10px] border border-(--border) bg-(--bg) px-3 py-2.5 text-center"
            >
              <div className="text-[20px]">{tile.emoji}</div>
              <div className="text-[20px] font-bold">{tileCounts[tile.status] || 0}</div>
              <div className="text-[11px] text-(--muted)">{t(tile.labelKey)}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="mb-4.5 rounded-[14px] border border-(--border) bg-(--card) p-4.5 pb-5">
        <h2 className="mb-3.5 text-[13px] font-semibold tracking-wide text-(--muted) uppercase">
          {t("stats.weeklyTitle")}
        </h2>
        {weeklyCounts.every((c) => c === 0) ? (
          <div className="text-xs text-(--muted)">{t("stats.noData")}</div>
        ) : (
          <div className="flex h-[120px] items-end gap-2.5">
            {weekKeys.map((k, i) => (
              <div key={k} className="flex flex-1 flex-col items-center gap-1">
                <div
                  title={`${k}: ${weeklyCounts[i]}`}
                  style={{
                    height: `${Math.max(4, (weeklyCounts[i] / maxWeekly) * 96)}px`,
                  }}
                  className="w-full rounded-t-[5px] bg-(--accent)"
                />
                <div className="text-[10px] whitespace-nowrap text-(--muted)">
                  {k.slice(5)}
                </div>
                <div className="text-[11px] font-semibold">{weeklyCounts[i]}</div>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="mb-4.5 rounded-[14px] border border-(--border) bg-(--card) p-4.5 pb-5">
        <h2 className="mb-3.5 text-[13px] font-semibold tracking-wide text-(--muted) uppercase">
          {t("stats.funnelTitle")}
        </h2>
        <div className="flex flex-col gap-2">
          {funnelCounts.map((f, i) => {
            const prev = i > 0 ? funnelCounts[i - 1].count : null;
            const pct = prev ? Math.round((f.count / prev) * 100) : 100;
            return (
              <div
                key={f.status}
                className="flex items-center gap-3 rounded-[9px] border border-(--border) bg-(--bg) px-3 py-2"
              >
                <span className="min-w-[100px] text-[13px] font-semibold">
                  {t(f.labelKey)}
                </span>
                <span className="text-[15px] font-bold">{f.count}</span>
                {prev !== null ? (
                  <span className="text-xs text-(--muted)">
                    {t("stats.pctOfPrev", { pct })}
                  </span>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>

      <div className="rounded-[14px] border border-(--border) bg-(--card) p-4.5 pb-5">
        <h2 className="mb-3.5 text-[13px] font-semibold tracking-wide text-(--muted) uppercase">
          {t("stats.activeTitle")}
        </h2>
        {activePipeline.length === 0 ? (
          <div className="text-xs text-(--muted)">{t("stats.empty")}</div>
        ) : (
          <div className="flex flex-col gap-2">
            {activePipeline.map(({ url, entry, job }) => (
              <div
                key={url}
                className="rounded-[9px] border border-(--border) bg-(--bg) px-3 py-2 text-[13px]"
              >
                <div className="flex flex-wrap items-center gap-2">
                  {job ? (
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener"
                      className="font-semibold text-(--fg) hover:underline"
                    >
                      {job.title} — {job.company}
                    </a>
                  ) : (
                    <a
                      href={url}
                      target="_blank"
                      rel="noopener"
                      className="break-all text-(--fg) hover:underline"
                    >
                      {url}
                    </a>
                  )}
                  <span className="text-xs text-(--muted)">{fmtDate(entry.ts, locale)}</span>
                </div>
                {entry.note ? (
                  <div className="mt-1 text-xs text-(--muted)">📝 {entry.note}</div>
                ) : null}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
