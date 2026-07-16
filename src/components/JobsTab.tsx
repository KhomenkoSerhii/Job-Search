"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useLocalStorage, loadJSON, saveJSON } from "@/hooks/useLocalStorage";
import { useI18n } from "@/hooks/useI18n";
import { getUserId } from "@/hooks/useUserId";
import type {
  AiScore,
  BoardSource,
  FilterState,
  Job,
  JobStatus,
  JobStatusEntry,
  StatusMap,
  FetchError,
} from "@/lib/types";
import { filterReason } from "@/lib/filter";
import { Filters, DEFAULT_FILTERS } from "@/components/Filters";
import { CompanyProbe } from "@/components/CompanyProbe";
import { JobsTable, sortJobs, type SortCol, type SortState } from "@/components/JobsTable";

const KEY_API = "jobSearchBuilder.api.v1";
const KEY_CACHE = "jobSearchBuilder.cache.v1";
const KEY_SEEN = "jobSearchBuilder.seen.v1";
const KEY_STATUS = "jobSearchBuilder.status.v1";
const KEY_AI = "jobSearchBuilder.ai.v1";
const KEY_PROFILE = "jobSearchBuilder.profile";

const DEFAULT_COMPANIES = [
  "# Ashby",
  "ashby:clickup",
  "ashby:linear",
  "ashby:openai",
  "ashby:supabase",
  "ashby:elevenlabs",
  "# Lever",
  "lever:spotify",
  "lever:palantir",
  "lever:binance",
  "# Greenhouse",
  "greenhouse:gitlab",
  "greenhouse:duolingo",
  "# Workable",
  "workable:netguru",
].join("\n");

const BOARD_OPTIONS: { id: BoardSource; label: string }[] = [
  { id: "remotive", label: "Remotive" },
  { id: "remoteok", label: "RemoteOK" },
  { id: "arbeitnow", label: "Arbeitnow" },
  { id: "jobicy", label: "Jobicy" },
  { id: "hnhiring", label: "HN Hiring" },
  { id: "dou", label: "DOU" },
];
const DEFAULT_BOARDS: BoardSource[] = ["remotive", "arbeitnow"];

type ViewMode = "all" | "new" | "star" | "applied" | "hidden";

interface ApiState {
  companies: string;
  boards: BoardSource[];
  filters: FilterState;
  view: ViewMode;
}

const DEFAULT_STATE: ApiState = {
  companies: DEFAULT_COMPANIES,
  boards: DEFAULT_BOARDS,
  filters: DEFAULT_FILTERS,
  view: "all",
};

const APPLIED_STATUSES: JobStatus[] = [
  "applied",
  "screening",
  "interview",
  "offer",
  "rejected",
];

function parseCompanyLines(text: string): string[] {
  return text
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith("#"));
}

export function JobsTab() {
  const { t } = useI18n();
  const [state, setState] = useLocalStorage<ApiState>(KEY_API, DEFAULT_STATE);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [errors, setErrors] = useState<FetchError[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusLine, setStatusLine] = useState("");
  const [statusMap, setStatusMap] = useState<StatusMap>({});
  const [seen, setSeen] = useState<Set<string>>(new Set());
  const [newUrls, setNewUrls] = useState<Set<string>>(new Set());
  const [aiScores, setAiScores] = useState<Record<string, AiScore>>({});
  const [aiLoading, setAiLoading] = useState(false);
  const [sort, setSort] = useState<SortState>({ col: "date", dir: -1 });
  const [syncLabel, setSyncLabel] = useState<"" | "cloud" | "local">("");

  const kvEnabledRef = useRef(false);
  const initializedRef = useRef(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // hydrate localStorage-only bits on mount, then try cloud sync (B1)
  useEffect(() => {
    const localStatuses = loadJSON<StatusMap>(KEY_STATUS, {});
    const localSeenArr = loadJSON<string[]>(KEY_SEEN, []);
    setStatusMap(localStatuses);
    setSeen(new Set(localSeenArr));
    setAiScores(loadJSON<Record<string, AiScore>>(KEY_AI, {}));

    const cache = loadJSON<{ ts: number; jobs: Job[] } | null>(KEY_CACHE, null);
    if (cache && cache.jobs) {
      setJobs(cache.jobs);
      const hours = Math.round((Date.now() - cache.ts) / 3600000);
      setStatusLine(
        t("jobs.cacheShown", {
          age: hours < 1 ? t("jobs.cacheLessHour") : t("jobs.cacheHoursAgo", { hours }),
        }),
      );
    }

    (async () => {
      try {
        const r = await fetch("/api/state", {
          headers: { "x-user-id": getUserId() },
        });
        const data = await r.json();
        if (!data.enabled) {
          kvEnabledRef.current = false;
          setSyncLabel("local");
          return;
        }
        kvEnabledRef.current = true;
        const remoteStatuses = (data.statuses || {}) as StatusMap;
        const merged: StatusMap = { ...localStatuses };
        for (const [url, remoteEntry] of Object.entries(remoteStatuses)) {
          const cur = merged[url];
          if (!cur || remoteEntry.ts >= cur.ts) merged[url] = remoteEntry;
        }
        const mergedSeenSet = new Set([...localSeenArr, ...((data.seen as string[]) || [])]);
        const trimmedSeen = [...mergedSeenSet].slice(-30000);
        saveJSON(KEY_STATUS, merged);
        saveJSON(KEY_SEEN, trimmedSeen);
        setStatusMap(merged);
        setSeen(new Set(trimmedSeen));
        setSyncLabel("cloud");
      } catch {
        kvEnabledRef.current = false;
        setSyncLabel("local");
      } finally {
        initializedRef.current = true;
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // debounced PUT after any status/seen change, only when KV sync is enabled (B1)
  useEffect(() => {
    if (!initializedRef.current || !kvEnabledRef.current) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      fetch("/api/state", {
        method: "PUT",
        headers: { "Content-Type": "application/json", "x-user-id": getUserId() },
        body: JSON.stringify({ statuses: statusMap, seen: [...seen] }),
      }).catch(() => {});
    }, 2000);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [statusMap, seen]);

  const setStatus = (url: string, status: JobStatus | "") => {
    setStatusMap((prev) => {
      const next = { ...prev };
      if (!status) delete next[url];
      else next[url] = { ...(next[url] || {}), status, ts: Date.now() };
      saveJSON(KEY_STATUS, next);
      return next;
    });
  };

  const setNote = (url: string, note: string, followupAt: number | null) => {
    setStatusMap((prev) => {
      const next = { ...prev };
      const cur = next[url];
      const entry: JobStatusEntry = {
        status: cur?.status ?? "star",
        ts: Date.now(),
        note: note || undefined,
        followupAt,
      };
      next[url] = entry;
      saveJSON(KEY_STATUS, next);
      return next;
    });
  };

  const setFilters = (filters: FilterState) => setState((s) => ({ ...s, filters }));

  const setSortCol = (col: SortCol) => {
    setSort((prev) =>
      prev.col === col
        ? { col, dir: (prev.dir * -1) as 1 | -1 }
        : { col, dir: col === "date" || col === "relevance" ? -1 : 1 },
    );
  };

  const load = async () => {
    const companies = parseCompanyLines(state.companies);
    if (!companies.length && !state.boards.length) {
      setStatusLine(t("jobs.emptyCompanies"));
      return;
    }
    setLoading(true);
    setStatusLine(t("jobs.loading"));
    try {
      const r = await fetch("/api/jobs", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ companies, boards: state.boards }),
      });
      const data: { jobs: Job[]; errors: FetchError[] } = await r.json();
      if (!r.ok) {
        throw new Error("errors" in data ? t("jobs.httpError") : `HTTP ${r.status}`);
      }
      setJobs(data.jobs);
      setErrors(data.errors || []);

      // seen-tracking: mark new before merging into seen set
      const nextNew = new Set<string>();
      data.jobs.forEach((j) => {
        if (!seen.has(j.url)) nextNew.add(j.url);
      });
      setNewUrls(nextNew);
      const mergedSeen = new Set(seen);
      data.jobs.forEach((j) => mergedSeen.add(j.url));
      const trimmed = [...mergedSeen].slice(-30000);
      setSeen(new Set(trimmed));
      saveJSON(KEY_SEEN, trimmed);

      // cache без описів
      saveJSON(KEY_CACHE, {
        ts: Date.now(),
        jobs: data.jobs.map((j) => ({ ...j, description: "" })),
      });

      const breakdown = computeBreakdown(data.jobs, state.filters);
      const newCount = nextNew.size;
      setStatusLine(
        t("jobs.fetched", {
          count: data.jobs.length,
          sources: companies.length + state.boards.length,
          newCount,
        }) +
          (breakdown ? t("jobs.filteredOut", { breakdown }) : "") +
          (data.errors && data.errors.length
            ? `\n${t("jobs.fetchErrorsHeader")}\n${data.errors
                .map((e) => `${e.source} — ${e.message}`)
                .join("\n")}`
            : ""),
      );
    } catch (e) {
      setStatusLine(t("jobs.loadError", { msg: (e as Error).message }));
    } finally {
      setLoading(false);
    }
  };

  function computeBreakdown(list: Job[], filters: FilterState): string {
    const dropped: Record<string, number> = {};
    list.forEach((j) => {
      const reason = filterReason(j, filters);
      if (reason) dropped[reason] = (dropped[reason] || 0) + 1;
    });
    return Object.entries(dropped)
      .sort((a, b) => b[1] - a[1])
      .map(([k, v]) => `${k}: −${v}`)
      .join(", ");
  }

  const filteredJobs = useMemo(() => {
    return jobs.filter((j) => {
      const st = statusMap[j.url]?.status;
      if (state.view === "hidden") return st === "hidden";
      if (st === "hidden") return false;
      if (state.view === "star") return st === "star";
      if (state.view === "applied") return !!st && APPLIED_STATUSES.includes(st);
      if (state.view === "new")
        return newUrls.has(j.url) && filterReason(j, state.filters) === null;
      return filterReason(j, state.filters) === null;
    });
  }, [jobs, statusMap, state.view, state.filters, newUrls]);

  const runAiScore = async () => {
    const top = sortJobs(filteredJobs, sort, state.filters, aiScores).slice(0, 20);
    if (!top.length) {
      setStatusLine(t("jobs.noJobsToScore"));
      return;
    }
    setAiLoading(true);
    setStatusLine(t("jobs.scoring"));
    try {
      const payload = top.map((j) => ({
        url: j.url,
        title: j.title,
        company: j.company,
        locations: j.locations,
        ...(j.description ? { description: j.description } : {}),
      }));
      const profile = typeof window !== "undefined"
        ? (window.localStorage.getItem(KEY_PROFILE) ?? "")
        : "";
      const r = await fetch("/api/ai-score", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-user-id": getUserId() },
        body: JSON.stringify({ jobs: payload, profile }),
      });
      const data = await r.json();
      if (r.status === 503 || r.status === 400) {
        setStatusLine(data.error || t("jobs.aiUnavailable"));
        return;
      }
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const scores: AiScore[] = data.scores || [];
      setAiScores((prev) => {
        const next = { ...prev };
        scores.forEach((s) => {
          next[s.url] = s;
        });
        saveJSON(KEY_AI, next);
        return next;
      });
      setStatusLine(t("jobs.scored", { count: scores.length }));
    } catch (e) {
      setStatusLine(t("jobs.aiError", { msg: (e as Error).message }));
    } finally {
      setAiLoading(false);
    }
  };

  const addCompany = (line: string) => {
    setState((s) => {
      if (s.companies.includes(line)) return s;
      const companies = s.companies.trimEnd() + "\n" + line + "\n";
      return { ...s, companies };
    });
  };

  const toggleBoard = (id: BoardSource) => {
    setState((s) => ({
      ...s,
      boards: s.boards.includes(id)
        ? s.boards.filter((b) => b !== id)
        : [...s.boards, id],
    }));
  };

  return (
    <div>
      <div className="mb-4.5 rounded-[14px] border border-(--border) bg-(--card) p-4.5 pb-5">
        <h2 className="mb-3.5 text-[13px] font-semibold tracking-wide text-(--muted) uppercase">
          {t("jobs.companiesTitle")}
        </h2>
        <div className="mb-3.5">
          <label className="mb-1.5 block text-[13px] font-semibold">
            {t("jobs.companiesLabel")}
          </label>
          <textarea
            value={state.companies}
            onChange={(e) => setState((s) => ({ ...s, companies: e.target.value }))}
            className="min-h-[110px] w-full resize-y rounded-[9px] border border-(--border) bg-(--bg) px-3 py-2.5 text-sm text-(--fg)"
          />
        </div>
        <div
          className="mb-3.5 text-xs text-(--muted)"
          dangerouslySetInnerHTML={{ __html: t("jobs.formatsNoteHtml") }}
        />

        <div className="mb-2">
          <label className="mb-1.5 block text-[13px] font-semibold">
            {t("jobs.boardsLabel")}
          </label>
          <div className="flex flex-wrap gap-4">
            {BOARD_OPTIONS.map((b) => (
              <label
                key={b.id}
                className="inline-flex items-center gap-2 text-[13px] font-semibold"
              >
                <input
                  type="checkbox"
                  checked={state.boards.includes(b.id)}
                  onChange={() => toggleBoard(b.id)}
                />
                {b.label}
              </label>
            ))}
          </div>
        </div>

        <CompanyProbe onAdd={addCompany} />
      </div>

      <div className="mb-4.5">
        <Filters value={state.filters} onChange={setFilters} />
      </div>

      <div className="rounded-[14px] border border-(--border) bg-(--card) p-4.5 pb-5">
        <h2 className="mb-3.5 text-[13px] font-semibold tracking-wide text-(--muted) uppercase">
          {t("jobs.resultsTitle")}
        </h2>
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={loading}
            onClick={load}
            className="cursor-pointer rounded-[9px] border border-(--accent) bg-(--accent) px-3.5 py-2 text-[13px] font-semibold text-(--accent-fg) disabled:opacity-50"
          >
            {t("jobs.load")}
          </button>
          <button
            type="button"
            disabled={aiLoading}
            onClick={runAiScore}
            className="cursor-pointer rounded-[9px] border border-(--border) bg-(--card) px-3.5 py-2 text-[13px] font-semibold text-(--fg) disabled:opacity-50"
          >
            {aiLoading ? t("jobs.scoring") : t("jobs.aiScoreButton")}
          </button>
          <select
            value={state.view}
            onChange={(e) => setState((s) => ({ ...s, view: e.target.value as ViewMode }))}
            className="rounded-[9px] border border-(--border) bg-(--bg) px-3 py-2 text-[13px] text-(--fg)"
          >
            <option value="all">{t("jobs.view.all")}</option>
            <option value="new">{t("jobs.view.new")}</option>
            <option value="star">{t("jobs.view.star")}</option>
            <option value="applied">{t("jobs.view.applied")}</option>
            <option value="hidden">{t("jobs.view.hidden")}</option>
          </select>
          <span className="text-xs text-(--muted)">
            {jobs.length
              ? t("jobs.shown", { n: filteredJobs.length, m: jobs.length })
              : ""}
          </span>
          {syncLabel ? (
            <span className="text-xs text-(--muted)">
              {syncLabel === "cloud" ? t("jobs.syncCloud") : t("jobs.syncLocal")}
            </span>
          ) : null}
        </div>
        {statusLine ? (
          <div className="mt-3 text-[12.5px] whitespace-pre-wrap text-(--muted)">
            {statusLine}
          </div>
        ) : null}
        {jobs.length > 0 && !filteredJobs.length ? (
          <div className="mt-3 text-xs text-(--muted)">{t("jobs.noneMatched")}</div>
        ) : filteredJobs.length === 0 ? null : (
          <JobsTable
            jobs={filteredJobs}
            filters={state.filters}
            statusMap={statusMap}
            onStatusChange={setStatus}
            onNoteSave={setNote}
            newUrls={newUrls}
            aiScores={aiScores}
            sort={sort}
            onSortChange={setSortCol}
          />
        )}
      </div>
    </div>
  );
}
