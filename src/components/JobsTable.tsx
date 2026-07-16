"use client";

import { Fragment, useMemo, useState } from "react";
import { useI18n } from "@/hooks/useI18n";
import type { AiScore, FilterState, Job, JobStatus, StatusMap } from "@/lib/types";
import { scoreJob } from "@/lib/filter";

const BOARD_SOURCES = new Set([
  "remotive",
  "remoteok",
  "arbeitnow",
  "jobicy",
  "hnhiring",
  "dou",
]);

export type SortCol = "date" | "company" | "title" | "loc" | "relevance";
export type SortState = { col: SortCol; dir: 1 | -1 };

function fmtAge(
  iso: string | null,
  t: (key: string, vars?: Record<string, string | number>) => string,
): string {
  if (!iso) return t("table.statusNone");
  const d = new Date(iso);
  const days = Math.floor((Date.now() - d.getTime()) / 86400000);
  if (days === 0) return t("table.today");
  if (days === 1) return t("table.yesterday");
  return t("table.daysAgo", { n: days });
}

function fmtLocs(locs: string[]): { shown: string; more: number } {
  const MAX = 5;
  return {
    shown: locs.slice(0, MAX).join(" · "),
    more: locs.length - MAX,
  };
}

function toDateInputValue(ts: number | null | undefined): string {
  if (!ts) return "";
  return new Date(ts).toISOString().slice(0, 10);
}

function scoreColor(score: number): string {
  if (score >= 7) return "text-(--ok)";
  if (score >= 4) return "text-(--muted)";
  return "text-[#dc2626]";
}

export function sortJobs(
  jobs: Job[],
  sort: SortState,
  filters: FilterState,
  aiScores: Record<string, AiScore>,
): Job[] {
  const cmp: Record<SortCol, (a: Job, b: Job) => number> = {
    date: (a, b) =>
      (a.published ? new Date(a.published).getTime() : 0) -
      (b.published ? new Date(b.published).getTime() : 0),
    company: (a, b) => a.company.localeCompare(b.company),
    title: (a, b) => a.title.localeCompare(b.title),
    loc: (a, b) => a.locations.join().localeCompare(b.locations.join()),
    relevance: (a, b) => {
      const av = aiScores[a.url]?.score ?? scoreJob(a, filters);
      const bv = aiScores[b.url]?.score ?? scoreJob(b, filters);
      return av - bv;
    },
  };
  const fn = cmp[sort.col];
  return [...jobs].sort((a, b) => fn(a, b) * sort.dir);
}

export function JobsTable({
  jobs,
  filters,
  statusMap,
  onStatusChange,
  onNoteSave,
  newUrls,
  aiScores,
  sort,
  onSortChange,
}: {
  jobs: Job[];
  filters: FilterState;
  statusMap: StatusMap;
  onStatusChange: (url: string, status: JobStatus | "") => void;
  onNoteSave: (url: string, note: string, followupAt: number | null) => void;
  newUrls: Set<string>;
  aiScores: Record<string, AiScore>;
  sort: SortState;
  onSortChange: (col: SortCol) => void;
}) {
  const { t } = useI18n();
  const [expandedUrl, setExpandedUrl] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [dateDraft, setDateDraft] = useState("");

  const STATUS_OPTIONS: { value: JobStatus | ""; label: string }[] = [
    { value: "", label: t("table.statusNone") },
    { value: "star", label: t("table.status.star") },
    { value: "hidden", label: t("table.status.hidden") },
    { value: "applied", label: t("table.status.applied") },
    { value: "screening", label: t("table.status.screening") },
    { value: "interview", label: t("table.status.interview") },
    { value: "offer", label: t("table.status.offer") },
    { value: "rejected", label: t("table.status.rejected") },
  ];

  const sorted = useMemo(
    () => sortJobs(jobs, sort, filters, aiScores),
    [jobs, sort, filters, aiScores],
  );

  const arrow = (c: SortCol) =>
    sort.col === c ? (sort.dir === 1 ? " ↑" : " ↓") : "";

  const openNotes = (url: string) => {
    if (expandedUrl === url) {
      setExpandedUrl(null);
      return;
    }
    const entry = statusMap[url];
    setNoteDraft(entry?.note ?? "");
    setDateDraft(toDateInputValue(entry?.followupAt));
    setExpandedUrl(url);
  };

  const saveNotes = (url: string) => {
    const followupAt = dateDraft ? new Date(dateDraft).getTime() : null;
    onNoteSave(url, noteDraft, followupAt);
    setExpandedUrl(null);
  };

  return (
    <div className="mt-3.5">
      <div className="mb-2 flex items-center gap-2 text-xs text-(--muted)">
        <span>{t("table.sortLabel")}</span>
        <button
          type="button"
          onClick={() => onSortChange("date")}
          className={
            "cursor-pointer rounded-full px-2 py-0.5 " +
            (sort.col === "date" ? "bg-(--chip) text-(--accent)" : "")
          }
        >
          {t("table.sortDate")}{arrow("date")}
        </button>
        <button
          type="button"
          onClick={() => onSortChange("relevance")}
          className={
            "cursor-pointer rounded-full px-2 py-0.5 " +
            (sort.col === "relevance" ? "bg-(--chip) text-(--accent)" : "")
          }
        >
          {t("table.sortRelevance")}{arrow("relevance")}
        </button>
      </div>
      <div className="overflow-x-auto rounded-[10px] border border-(--border)">
      <table className="w-full min-w-[720px] border-collapse bg-(--bg) text-[13px]">
        <thead>
          <tr>
            <th
              onClick={() => onSortChange("date")}
              className="sticky top-0 cursor-pointer bg-(--card) px-3 py-2.5 text-left text-[11px] font-normal tracking-wide text-(--muted) uppercase select-none hover:text-(--accent)"
            >
              {t("table.colDate")}{arrow("date")}
            </th>
            <th
              onClick={() => onSortChange("company")}
              className="sticky top-0 cursor-pointer bg-(--card) px-3 py-2.5 text-left text-[11px] font-normal tracking-wide text-(--muted) uppercase select-none hover:text-(--accent)"
            >
              {t("table.colCompany")}{arrow("company")}
            </th>
            <th
              onClick={() => onSortChange("title")}
              className="sticky top-0 cursor-pointer bg-(--card) px-3 py-2.5 text-left text-[11px] font-normal tracking-wide text-(--muted) uppercase select-none hover:text-(--accent)"
            >
              {t("table.colTitle")}{arrow("title")}
            </th>
            <th
              onClick={() => onSortChange("loc")}
              className="sticky top-0 cursor-pointer bg-(--card) px-3 py-2.5 text-left text-[11px] font-normal tracking-wide text-(--muted) uppercase select-none hover:text-(--accent)"
            >
              {t("table.colLocations")}{arrow("loc")}
            </th>
            <th className="sticky top-0 bg-(--card) px-3 py-2.5 text-left text-[11px] font-normal tracking-wide text-(--muted) uppercase">
              {t("table.colSalary")}
            </th>
            <th className="sticky top-0 bg-(--card) px-3 py-2.5 text-left text-[11px] font-normal tracking-wide text-(--muted) uppercase">
              {t("table.colStatus")}
            </th>
            <th className="sticky top-0 bg-(--card) px-3 py-2.5 text-left text-[11px] text-(--muted) uppercase">
              {t("table.colActions")}
            </th>
          </tr>
        </thead>
        <tbody>
          {sorted.map((j) => {
            const entry = statusMap[j.url];
            const st = entry?.status ?? "";
            const isNew = newUrls.has(j.url);
            const { shown, more } = fmtLocs(j.locations);
            const ai = aiScores[j.url];
            const hasNote = !!entry?.note;
            const followupPast = !!entry?.followupAt && entry.followupAt < Date.now();
            const isExpanded = expandedUrl === j.url;
            return (
              <Fragment key={j.id}>
                <tr
                  className={
                    "border-b border-(--border) last:border-b-0 " +
                    (st === "star" ? "bg-[rgba(124,131,255,0.08)]" : "")
                  }
                >
                  <td
                    title={j.published ? j.published.slice(0, 10) : ""}
                    className="px-3 py-2 align-top text-xs whitespace-nowrap text-(--muted)"
                  >
                    {fmtAge(j.published, t)}
                  </td>
                  <td className="px-3 py-2 align-top text-xs font-bold whitespace-nowrap text-(--accent)">
                    {j.company}
                  </td>
                  <td className="px-3 py-2 align-top">
                    <a
                      href={j.url}
                      target="_blank"
                      rel="noopener"
                      className="font-semibold text-(--fg) hover:underline"
                    >
                      {j.title}
                    </a>{" "}
                    {ai ? (
                      <span
                        title={ai.verdict}
                        className={
                          "rounded-full bg-(--chip) px-1.5 py-0.5 text-[10px] font-bold " +
                          scoreColor(ai.score)
                        }
                      >
                        {ai.score}/10
                      </span>
                    ) : null}{" "}
                    {hasNote ? (
                      <span title={entry?.note} className="text-[11px]">
                        📝
                      </span>
                    ) : null}{" "}
                    {followupPast ? (
                      <span title={t("table.followupPastTitle")} className="text-[11px]">
                        ⏰
                      </span>
                    ) : null}{" "}
                    {isNew ? (
                      <span className="rounded-full bg-(--chip) px-1.5 py-0.5 text-[10px] font-bold text-[#d97706]">
                        {t("table.newTag")}
                      </span>
                    ) : null}{" "}
                    {j.remote ? (
                      <span className="rounded-full bg-(--chip) px-1.5 py-0.5 text-[10px] font-bold text-(--ok)">
                        {t("table.remoteTag")}
                      </span>
                    ) : null}{" "}
                    {j.dupCount && j.dupCount > 1 ? (
                      <span className="rounded-full bg-(--chip) px-1.5 py-0.5 text-[10px] font-bold text-(--muted)">
                        ×{j.dupCount}
                      </span>
                    ) : null}{" "}
                    {BOARD_SOURCES.has(j.source) ? (
                      <span className="rounded-full bg-(--chip) px-1.5 py-0.5 text-[10px] font-bold text-(--ok)">
                        {j.source}
                      </span>
                    ) : null}
                  </td>
                  <td
                    title={j.locations.join(" · ")}
                    className="max-w-[320px] px-3 py-2 align-top text-xs text-(--muted)"
                  >
                    {shown}
                    {more > 0 ? <b> +{more}</b> : null}
                  </td>
                  <td
                    title={j.salary ?? ""}
                    className="px-3 py-2 align-top text-xs whitespace-nowrap text-(--muted)"
                  >
                    {j.salary ?? "—"}
                  </td>
                  <td className="px-3 py-2 align-top">
                    <div className="flex items-center gap-1.5">
                      <select
                        value={st}
                        onChange={(e) =>
                          onStatusChange(j.url, e.target.value as JobStatus | "")
                        }
                        className="rounded-[7px] border border-(--border) bg-(--card) px-2 py-1 text-xs text-(--fg)"
                      >
                        {STATUS_OPTIONS.map((o) => (
                          <option key={o.value || "none"} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        title={t("table.noteTitle")}
                        onClick={() => openNotes(j.url)}
                        className={
                          "cursor-pointer rounded-[7px] border border-(--border) bg-(--card) px-1.5 py-1 text-xs " +
                          (isExpanded ? "text-(--accent)" : "text-(--fg)")
                        }
                      >
                        ✎
                      </button>
                    </div>
                  </td>
                  <td className="px-3 py-2 align-top whitespace-nowrap">
                    <a
                      href={j.url}
                      target="_blank"
                      rel="noopener"
                      className="text-xs font-semibold text-(--accent) hover:underline"
                    >
                      {t("table.open")}
                    </a>
                  </td>
                </tr>
                {isExpanded ? (
                  <tr key={j.id + ":notes"} className="border-b border-(--border) last:border-b-0">
                    <td colSpan={7} className="bg-(--card) px-3 py-3">
                      <div className="flex flex-wrap items-end gap-2.5">
                        <div className="min-w-[240px] flex-1">
                          <label className="mb-1 block text-[11px] font-semibold text-(--muted)">
                            {t("table.noteLabel")}
                          </label>
                          <textarea
                            value={noteDraft}
                            onChange={(e) => setNoteDraft(e.target.value)}
                            className="min-h-[60px] w-full resize-y rounded-[9px] border border-(--border) bg-(--bg) px-3 py-2 text-sm text-(--fg)"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[11px] font-semibold text-(--muted)">
                            {t("table.remindLabel")}
                          </label>
                          <input
                            type="date"
                            value={dateDraft}
                            onChange={(e) => setDateDraft(e.target.value)}
                            className="rounded-[9px] border border-(--border) bg-(--bg) px-3 py-2 text-sm text-(--fg)"
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => saveNotes(j.url)}
                          className="cursor-pointer rounded-[9px] border border-(--accent) bg-(--accent) px-3.5 py-2 text-[13px] font-semibold text-(--accent-fg)"
                        >
                          {t("table.save")}
                        </button>
                        <button
                          type="button"
                          onClick={() => setExpandedUrl(null)}
                          className="cursor-pointer rounded-[9px] border border-(--border) bg-(--card) px-3.5 py-2 text-[13px] font-semibold text-(--fg)"
                        >
                          {t("table.cancel")}
                        </button>
                      </div>
                    </td>
                  </tr>
                ) : null}
              </Fragment>
            );
          })}
        </tbody>
      </table>
      </div>
    </div>
  );
}
