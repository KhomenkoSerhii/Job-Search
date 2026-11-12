"use client";

import { useMemo, useState } from "react";
import { AlarmClock, Building2, Eye, Pencil, Search, StickyNote } from "lucide-react";
import { useI18n } from "@/hooks/useI18n";
import { useNow } from "@/hooks/useNow";
import type { AiScore, FilterState, Job, JobStatus, StatusMap } from "@/lib/types";
import { scoreJob } from "@/lib/filter";
import { JobViewModal } from "@/components/JobViewModal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Stagger } from "@/components/layout/Stagger";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type TFn = (key: string, vars?: Record<string, string | number>) => string;

// Shared status select (desktop + mobile). Radix does not accept an empty value,
// so "" (no status) is mapped to "none".
function StatusSelect({
  value,
  onChange,
  t,
}: {
  value: JobStatus | "";
  onChange: (status: JobStatus | "") => void;
  t: TFn;
}) {
  return (
    <Select
      value={value || "none"}
      onValueChange={(v) => onChange(v === "none" ? "" : (v as JobStatus))}
    >
      <SelectTrigger size="sm" className="text-xs">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {buildStatusOptions(t).map((o) => (
          <SelectItem key={o.value || "none"} value={o.value || "none"}>
            {o.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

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
  now: number,
  t: (key: string, vars?: Record<string, string | number>) => string,
): string {
  if (!iso) return t("table.statusNone");
  const d = new Date(iso);
  const days = Math.floor((now - d.getTime()) / 86400000);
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

// Mobile cards only have room for the first couple of locations (see B2).
function fmtLocsCompact(locs: string[]): { shown: string; more: number } {
  const MAX = 2;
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

// Shared list of status options — used by the table's row select and by
// JobViewModal so both write through the same onStatusChange contract.
export function buildStatusOptions(
  t: (key: string, vars?: Record<string, string | number>) => string,
): { value: JobStatus | ""; label: string }[] {
  return [
    { value: "", label: t("table.statusNone") },
    { value: "star", label: t("table.status.star") },
    { value: "hidden", label: t("table.status.hidden") },
    { value: "applied", label: t("table.status.applied") },
    { value: "screening", label: t("table.status.screening") },
    { value: "interview", label: t("table.status.interview") },
    { value: "offer", label: t("table.status.offer") },
    { value: "rejected", label: t("table.status.rejected") },
  ];
}

// Reused reviews link-outs — Glassdoor / Levels.fyi / Google search — shared
// between the table row and JobViewModal.
export function CompanyReviewLinks({
  company,
  t,
}: {
  company: string;
  t: (key: string, vars?: Record<string, string | number>) => string;
}) {
  if (!company) return null;
  return (
    <div className="flex items-center gap-1 whitespace-nowrap">
      <a
        href={`https://www.glassdoor.com/Search/results.htm?keyword=${encodeURIComponent(company)}`}
        target="_blank"
        rel="noopener"
        title={t("jobs.reviews.gd")}
        className="rounded-full bg-(--chip) px-1.5 py-0.5 text-[10px] font-bold text-(--muted) hover:text-(--accent-text)"
      >
        {t("jobs.reviews.gdShort")}
      </a>
      <a
        href={`https://www.levels.fyi/companies?search=${encodeURIComponent(company)}`}
        target="_blank"
        rel="noopener"
        title={t("jobs.reviews.levels")}
        className="rounded-full bg-(--chip) px-1.5 py-0.5 text-[10px] font-bold text-(--muted) hover:text-(--accent-text)"
      >
        {t("jobs.reviews.levelsShort")}
      </a>
      <a
        href={`https://www.google.com/search?q=${encodeURIComponent(company)}+company+reviews`}
        target="_blank"
        rel="noopener"
        title={t("jobs.reviews.google")}
        className="inline-flex items-center rounded-full bg-(--chip) px-1.5 py-0.5 text-[10px] font-bold text-(--muted) hover:text-(--accent-text)"
      >
        <Search size={10} className="inline shrink-0" />
      </a>
    </div>
  );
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
  pageSize,
  onShowMore,
  selectedUrls,
  onToggleSelect,
  onToggleSelectMany,
}: {
  jobs: Job[];
  filters: FilterState;
  statusMap: StatusMap;
  onStatusChange: (
    url: string,
    status: JobStatus | "",
    snapshot?: { title?: string; company?: string; url?: string },
  ) => void;
  onNoteSave: (
    url: string,
    note: string,
    followupAt: number | null,
    snapshot?: { title?: string; company?: string; url?: string },
  ) => void;
  newUrls: Set<string>;
  aiScores: Record<string, AiScore>;
  sort: SortState;
  onSortChange: (col: SortCol) => void;
  // B4: pagination — parent (JobsTab) owns pageSize so it can reset it to
  // 100 whenever filters/sort/view change, while this component just slices.
  pageSize: number;
  onShowMore: () => void;
  // Job selection for AI scoring — state lives in JobsTab (which also sends the
  // request), here just the checkboxes. Selection is not limited to the visible
  // page: "select all" acts on the current page, but clearing a filter does not reset it.
  selectedUrls: Set<string>;
  onToggleSelect: (url: string) => void;
  onToggleSelectMany: (urls: string[], checked: boolean) => void;
}) {
  const { t } = useI18n();
  // Job ages and overdue follow-ups are relative to "now"; taking it as state
  // keeps render pure and lets both refresh without a user interaction.
  const now = useNow();
  const [expandedUrl, setExpandedUrl] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [dateDraft, setDateDraft] = useState("");

  const [viewingUrl, setViewingUrl] = useState<string | null>(null);

  const sorted = useMemo(
    () => sortJobs(jobs, sort, filters, aiScores),
    [jobs, sort, filters, aiScores],
  );
  const visible = useMemo(() => sorted.slice(0, pageSize), [sorted, pageSize]);
  const hiddenCount = sorted.length - visible.length;

  const visibleUrls = useMemo(() => visible.map((j) => j.url), [visible]);
  const allVisibleSelected =
    visibleUrls.length > 0 && visibleUrls.every((u) => selectedUrls.has(u));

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

  const saveNotes = (url: string, job: Job) => {
    const followupAt = dateDraft ? new Date(dateDraft).getTime() : null;
    onNoteSave(url, noteDraft, followupAt, {
      title: job.title,
      company: job.company,
      url: job.url,
    });
    setExpandedUrl(null);
  };

  return (
    <div className="mt-3.5">
      <div className="mb-2 flex items-center gap-2 text-xs text-(--muted)">
        <span>{t("table.sortLabel")}</span>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onSortChange("date")}
          className={
            "h-6 rounded-full px-2 text-xs font-normal " +
            (sort.col === "date" ? "bg-(--chip) text-(--accent-text)" : "")
          }
        >
          {t("table.sortDate")}{arrow("date")}
        </Button>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => onSortChange("relevance")}
          className={
            "h-6 rounded-full px-2 text-xs font-normal " +
            (sort.col === "relevance" ? "bg-(--chip) text-(--accent-text)" : "")
          }
        >
          {t("table.sortRelevance")}{arrow("relevance")}
        </Button>
      </div>
      <div className="hidden overflow-x-auto rounded-xl border border-(--border) bg-(--card) md:block">
      <table className="w-full min-w-[900px] border-collapse bg-transparent text-[13px]">
        <thead>
          <tr>
            <th className="sticky top-0 w-9 bg-(--card) px-3 py-2.5 text-left">
              <Checkbox
                checked={allVisibleSelected}
                onCheckedChange={(c) => onToggleSelectMany(visibleUrls, c === true)}
                title={t("table.selectAll")}
                aria-label={t("table.selectAll")}
                className="align-middle"
              />
            </th>
            <th
              onClick={() => onSortChange("date")}
              className="sticky top-0 cursor-pointer bg-(--card) px-3 py-2.5 text-left text-[11px] font-normal tracking-wide text-(--muted) uppercase select-none hover:text-(--accent-text)"
            >
              {t("table.colDate")}{arrow("date")}
            </th>
            <th
              onClick={() => onSortChange("company")}
              className="sticky top-0 cursor-pointer bg-(--card) px-3 py-2.5 text-left text-[11px] font-normal tracking-wide text-(--muted) uppercase select-none hover:text-(--accent-text)"
            >
              {t("table.colCompany")}{arrow("company")}
            </th>
            <th
              onClick={() => onSortChange("title")}
              className="sticky top-0 cursor-pointer bg-(--card) px-3 py-2.5 text-left text-[11px] font-normal tracking-wide text-(--muted) uppercase select-none hover:text-(--accent-text)"
            >
              {t("table.colTitle")}{arrow("title")}
            </th>
            <th
              onClick={() => onSortChange("loc")}
              className="sticky top-0 cursor-pointer bg-(--card) px-3 py-2.5 text-left text-[11px] font-normal tracking-wide text-(--muted) uppercase select-none hover:text-(--accent-text)"
            >
              {t("table.colLocations")}{arrow("loc")}
            </th>
            <th className="sticky top-0 bg-(--card) px-3 py-2.5 text-left text-[11px] font-normal tracking-wide text-(--muted) uppercase">
              {t("table.colSalary")}
            </th>
            <th className="sticky top-0 bg-(--card) px-3 py-2.5 text-left text-[11px] font-normal tracking-wide text-(--muted) uppercase">
              {t("jobs.col.reviews")}
            </th>
            <th className="sticky top-0 bg-(--card) px-3 py-2.5 text-left text-[11px] font-normal tracking-wide text-(--muted) uppercase">
              {t("table.colStatus")}
            </th>
            <th className="sticky top-0 bg-(--card) px-3 py-2.5 text-left text-[11px] text-(--muted) uppercase">
              {t("table.colActions")}
            </th>
          </tr>
        </thead>
        <Stagger as="tbody">
          {visible.flatMap((j) => {
            const entry = statusMap[j.url];
            const st = entry?.status ?? "";
            const isNew = newUrls.has(j.url);
            const { shown, more } = fmtLocs(j.locations);
            const ai = aiScores[j.url];
            const hasNote = !!entry?.note;
            const followupPast = !!entry?.followupAt && entry.followupAt < now;
            const isExpanded = expandedUrl === j.url;
            return (
              [
                <tr
                  key={j.id}
                  className={
                    "border-b border-(--border) transition-[translate,background-color] duration-150 last:border-b-0 hover:-translate-y-px " +
                    (st === "star"
                      ? "bg-[color-mix(in_srgb,var(--accent)_8%,transparent)] hover:bg-[color-mix(in_srgb,var(--accent)_14%,var(--chip))]"
                      : "hover:bg-(--chip)")
                  }
                >
                  <td
                    className={
                      "px-3 py-2.5 align-top " +
                      (st === "star" ? "shadow-[inset_3px_0_0_var(--accent)]" : "")
                    }
                  >
                    <Checkbox
                      checked={selectedUrls.has(j.url)}
                      onCheckedChange={() => onToggleSelect(j.url)}
                      aria-label={t("table.selectRow", { title: j.title })}
                      className="align-middle"
                    />
                  </td>
                  <td
                    title={j.published ? j.published.slice(0, 10) : ""}
                    className="px-3 py-2.5 align-top text-xs whitespace-nowrap text-(--muted)"
                  >
                    {fmtAge(j.published, now, t)}
                  </td>
                  <td className="px-3 py-2.5 align-top text-xs font-bold whitespace-nowrap text-(--accent-text)">
                    {j.company}
                  </td>
                  <td className="px-3 py-2.5 align-top">
                    <a
                      href={j.url}
                      target="_blank"
                      rel="noopener"
                      className="font-semibold text-(--fg) hover:underline"
                    >
                      {j.title}
                    </a>{" "}
                    {ai ? (
                      <Badge variant="secondary" title={ai.verdict} className={scoreColor(ai.score)}>
                        {ai.score}/10
                      </Badge>
                    ) : null}{" "}
                    {ai?.companyNote ? (
                      <span title={ai.companyNote} className="inline-flex items-center text-[11px]">
                        <Building2 size={12} className="inline shrink-0" />
                      </span>
                    ) : null}{" "}
                    {hasNote ? (
                      <span title={entry?.note} className="inline-flex items-center text-[11px]">
                        <StickyNote size={12} className="inline shrink-0" />
                      </span>
                    ) : null}{" "}
                    {followupPast ? (
                      <span
                        title={t("table.followupPastTitle")}
                        className="inline-flex items-center text-[11px]"
                      >
                        <AlarmClock size={12} className="inline shrink-0" />
                      </span>
                    ) : null}{" "}
                    {isNew ? (
                      <Badge variant="secondary" className="text-[#d97706]">
                        {t("table.newTag")}
                      </Badge>
                    ) : null}{" "}
                    {j.remote ? (
                      <Badge variant="secondary" className="text-(--ok)">
                        {t("table.remoteTag")}
                      </Badge>
                    ) : null}{" "}
                    {j.dupCount && j.dupCount > 1 ? (
                      <Badge variant="muted">×{j.dupCount}</Badge>
                    ) : null}{" "}
                    {BOARD_SOURCES.has(j.source) ? (
                      <Badge variant="secondary" className="text-(--ok)">
                        {j.source}
                      </Badge>
                    ) : null}
                  </td>
                  <td
                    title={j.locations.join(" · ")}
                    className="max-w-[320px] px-3 py-2.5 align-top text-xs text-(--muted)"
                  >
                    {shown}
                    {more > 0 ? <b> +{more}</b> : null}
                  </td>
                  <td
                    title={j.salary ?? ""}
                    className="px-3 py-2.5 align-top text-xs whitespace-nowrap text-(--muted)"
                  >
                    {j.salary ?? "—"}
                  </td>
                  <td className="px-3 py-2.5 align-top">
                    <CompanyReviewLinks company={j.company} t={t} />
                  </td>
                  <td className="px-3 py-2.5 align-top">
                    <div className="flex items-center gap-1.5">
                      <StatusSelect
                        value={st}
                        t={t}
                        onChange={(status) =>
                          onStatusChange(j.url, status, {
                            title: j.title,
                            company: j.company,
                            url: j.url,
                          })
                        }
                      />
                      <Button
                        variant="outline"
                        size="icon"
                        title={t("table.noteTitle")}
                        onClick={() => openNotes(j.url)}
                        className={"size-8 " + (isExpanded ? "text-(--accent-text)" : "")}
                      >
                        <Pencil />
                      </Button>
                    </div>
                  </td>
                  <td className="px-3 py-2.5 align-top whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <a
                        href={j.url}
                        target="_blank"
                        rel="noopener"
                        className="text-xs font-semibold text-(--accent-text) hover:underline"
                      >
                        {t("table.open")}
                      </a>
                      <Button
                        variant="outline"
                        size="icon"
                        title={t("table.viewTitle")}
                        onClick={() => setViewingUrl(j.url)}
                        className="size-8"
                      >
                        <Eye />
                      </Button>
                    </div>
                  </td>
                </tr>,
                isExpanded ? (
                  <tr key={j.id + ":notes"} className="border-b border-(--border) last:border-b-0">
                    <td colSpan={9} className="bg-(--card) px-3 py-3">
                      <div className="flex flex-wrap items-end gap-2.5">
                        <div className="min-w-[240px] flex-1">
                          <Label className="mb-1 text-[11px] text-(--muted)">
                            {t("table.noteLabel")}
                          </Label>
                          <Textarea
                            value={noteDraft}
                            onChange={(e) => setNoteDraft(e.target.value)}
                            className="min-h-[60px] resize-y"
                          />
                        </div>
                        <div>
                          <Label className="mb-1 text-[11px] text-(--muted)">
                            {t("table.remindLabel")}
                          </Label>
                          <Input
                            type="date"
                            value={dateDraft}
                            onChange={(e) => setDateDraft(e.target.value)}
                            className="w-auto"
                          />
                        </div>
                        <Button onClick={() => saveNotes(j.url, j)}>{t("table.save")}</Button>
                        <Button variant="outline" onClick={() => setExpandedUrl(null)}>
                          {t("table.cancel")}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ) : null,
              ]
            );
          })}
        </Stagger>
      </table>
      </div>

      {/* Mobile card list — same handlers/snapshot contract as the table rows
          above (B2): one status select, notes (pencil), viewer (eye) per card. */}
      <Stagger className="flex flex-col gap-2.5 md:hidden">
        {visible.map((j) => {
          const entry = statusMap[j.url];
          const st = entry?.status ?? "";
          const isNew = newUrls.has(j.url);
          const { shown, more } = fmtLocsCompact(j.locations);
          const ai = aiScores[j.url];
          const hasNote = !!entry?.note;
          const followupPast = !!entry?.followupAt && entry.followupAt < now;
          const isExpanded = expandedUrl === j.url;
          return (
            <div
              key={j.id}
              className={
                "card-surface p-3 " +
                (st === "star" ? "border-l-[3px] border-l-(--accent)" : "")
              }
            >
              <div className="mb-1 flex items-start justify-between gap-2">
                <div className="flex items-start gap-2">
                  <Checkbox
                    checked={selectedUrls.has(j.url)}
                    onCheckedChange={() => onToggleSelect(j.url)}
                    aria-label={t("table.selectRow", { title: j.title })}
                    className="mt-1 shrink-0"
                  />
                  <a
                    href={j.url}
                    target="_blank"
                    rel="noopener"
                    className="font-semibold text-(--fg) hover:underline"
                  >
                    {j.title}
                  </a>
                </div>
                <span className="shrink-0 text-xs whitespace-nowrap text-(--muted)">
                  {fmtAge(j.published, now, t)}
                </span>
              </div>
              <div className="mb-1.5 flex flex-wrap items-center gap-1">
                {ai ? (
                  <Badge variant="secondary" title={ai.verdict} className={scoreColor(ai.score)}>
                    {ai.score}/10
                  </Badge>
                ) : null}
                {ai?.companyNote ? (
                  <span title={ai.companyNote} className="inline-flex items-center text-[11px]">
                    <Building2 size={12} className="inline shrink-0" />
                  </span>
                ) : null}
                {hasNote ? (
                  <span title={entry?.note} className="inline-flex items-center text-[11px]">
                    <StickyNote size={12} className="inline shrink-0" />
                  </span>
                ) : null}
                {followupPast ? (
                  <span
                    title={t("table.followupPastTitle")}
                    className="inline-flex items-center text-[11px]"
                  >
                    <AlarmClock size={12} className="inline shrink-0" />
                  </span>
                ) : null}
                {isNew ? (
                  <Badge variant="secondary" className="text-[#d97706]">
                    {t("table.newTag")}
                  </Badge>
                ) : null}
                {j.remote ? (
                  <Badge variant="secondary" className="text-(--ok)">
                    {t("table.remoteTag")}
                  </Badge>
                ) : null}
                {j.dupCount && j.dupCount > 1 ? (
                  <Badge variant="muted">×{j.dupCount}</Badge>
                ) : null}
                {BOARD_SOURCES.has(j.source) ? (
                  <Badge variant="secondary" className="text-(--ok)">
                    {j.source}
                  </Badge>
                ) : null}
              </div>
              <div className="mb-1 text-xs font-bold text-(--accent-text)">{j.company}</div>
              <div className="mb-1.5 text-xs text-(--muted)">
                {fmtAge(j.published, now, t)}
                {j.salary ? <> · {j.salary}</> : null}
                {shown ? <> · {shown}</> : null}
                {more > 0 ? <b> +{more}</b> : null}
              </div>
              <div className="mb-2">
                <CompanyReviewLinks company={j.company} t={t} />
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <StatusSelect
                  value={st}
                  t={t}
                  onChange={(status) =>
                    onStatusChange(j.url, status, {
                      title: j.title,
                      company: j.company,
                      url: j.url,
                    })
                  }
                />
                <Button
                  variant="outline"
                  size="icon"
                  title={t("table.noteTitle")}
                  onClick={() => openNotes(j.url)}
                  className={isExpanded ? "text-(--accent-text)" : undefined}
                >
                  <Pencil />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  title={t("table.viewTitle")}
                  onClick={() => setViewingUrl(j.url)}
                >
                  <Eye />
                </Button>
                <Button variant="outline" asChild className="text-(--accent-text)">
                  <a href={j.url} target="_blank" rel="noopener">
                    {t("table.open")}
                  </a>
                </Button>
              </div>
              {isExpanded ? (
                <div className="mt-2.5 flex flex-wrap items-end gap-2.5 border-t border-(--border) pt-2.5">
                  <div className="min-w-[200px] flex-1">
                    <Label className="mb-1 text-[11px] text-(--muted)">
                      {t("table.noteLabel")}
                    </Label>
                    <Textarea
                      value={noteDraft}
                      onChange={(e) => setNoteDraft(e.target.value)}
                      className="min-h-[60px] resize-y bg-card"
                    />
                  </div>
                  <div>
                    <Label className="mb-1 text-[11px] text-(--muted)">
                      {t("table.remindLabel")}
                    </Label>
                    <Input
                      type="date"
                      value={dateDraft}
                      onChange={(e) => setDateDraft(e.target.value)}
                      className="w-auto bg-card"
                    />
                  </div>
                  <Button onClick={() => saveNotes(j.url, j)}>{t("table.save")}</Button>
                  <Button variant="outline" onClick={() => setExpandedUrl(null)}>
                    {t("table.cancel")}
                  </Button>
                </div>
              ) : null}
            </div>
          );
        })}
      </Stagger>

      {hiddenCount > 0 ? (
        <div className="mt-3 flex justify-center">
          <Button variant="outline" onClick={onShowMore}>
            {t("table.showMore", { n: hiddenCount })}
          </Button>
        </div>
      ) : null}

      {viewingUrl ? (
        (() => {
          const job = sorted.find((j) => j.url === viewingUrl);
          if (!job) return null;
          return (
            <JobViewModal
              job={job}
              status={statusMap[job.url]?.status ?? ""}
              onStatusChange={onStatusChange}
              aiScore={aiScores[job.url]}
              onClose={() => setViewingUrl(null)}
            />
          );
        })()
      ) : null}
    </div>
  );
}
