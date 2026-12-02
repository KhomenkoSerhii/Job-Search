"use client";

import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { Cloud, Sparkles, TriangleAlert, Zap } from "lucide-react";
import { useLocalStorage, loadJSON, saveJSON, subscribe } from "@/hooks/useLocalStorage";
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
import { filterReason, dedupeJobs } from "@/lib/filter";
import { Filters, DEFAULT_FILTERS } from "@/components/Filters";
import { CompanyProbe } from "@/components/CompanyProbe";
import { JobsTable, type SortCol, type SortState } from "@/components/JobsTable";
import { COMPANY_PACKS } from "@/lib/catalog";
import { MAX_AI_JOBS } from "@/lib/ai-limits";
import { mergeRemoved, mergeStatuses, trackRemoved, type RemovedMap } from "@/lib/status-sync";
import { belongsToWorkspace, type Workspace } from "@/lib/workspace";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Panel, PanelFooter } from "@/components/layout/Panel";
import { SidebarLayout, SIDEBAR_PANEL_CLASS, SIDEBAR_BODY_CLASS } from "@/components/layout/SidebarLayout";
import { cn } from "@/lib/utils";

const KEY_API = "jobSearchBuilder.api.v1";
const KEY_CACHE = "jobSearchBuilder.cache.v1";
const KEY_SEEN = "jobSearchBuilder.seen.v1";
const KEY_STATUS = "jobSearchBuilder.status.v1";
// Deleted statuses, so the cloud sync removes them too instead of bringing them back.
const KEY_REMOVED = "jobSearchBuilder.statusRemoved.v1";
const KEY_AI = "jobSearchBuilder.ai.v1";
const KEY_PROFILE = "jobSearchBuilder.profile";
// Active workspace (shared key). Each workspace's state (companies/
// boards/filters/view, job cache, AI scores) lives under suffixed keys.
const KEY_WORKSPACE = "jobSearchBuilder.jobsWorkspace.v1";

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
  { id: "djinni", label: "Djinni" },
];
// Boards per workspace: DOU is Ukrainian, the rest are global aggregators. Each
// workspace only sees its own (irrelevant boards removed from the UI).
const BOARDS_BY_WORKSPACE: Record<Workspace, BoardSource[]> = {
  ua: ["dou", "djinni"],
  global: ["remotive", "remoteok", "arbeitnow", "jobicy", "hnhiring"],
};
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

// UA workspace default: companies from the UA packs (product + IT services) and the DOU board.
const UA_PACK_IDS = new Set(["uaProduct", "uaServices"]);
const DEFAULT_COMPANIES_UA = COMPANY_PACKS.filter((p) => UA_PACK_IDS.has(p.id))
  .flatMap((p) => p.lines)
  .join("\n");
const DEFAULT_STATE_UA: ApiState = {
  companies: DEFAULT_COMPANIES_UA,
  boards: ["dou", "djinni"],
  filters: DEFAULT_FILTERS,
  view: "all",
};

// B4: first page of the (filtered+sorted) list; "show more" bumps it by the
// same amount, reset back to the base whenever filters/sort/view change.
const PAGE_SIZE_STEP = 100;
// B5: companies are fetched in small sequential chunks so the status line can
// report per-source progress instead of one opaque spinner.
const COMPANY_CHUNK_SIZE = 5;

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

function JobsWorkspace({ workspace, marketSwitch }: { workspace: Workspace; marketSwitch: ReactNode }) {
  const { t } = useI18n();
  const fid = useId();
  // Each workspace's state is under suffixed keys. Statuses/seen/profile are
  // deliberately shared (a job's status by URL is the same across workspaces).
  const kApi = `${KEY_API}:${workspace}`;
  const kCache = `${KEY_CACHE}:${workspace}`;
  const kAi = `${KEY_AI}:${workspace}`;
  const defaultState = workspace === "ua" ? DEFAULT_STATE_UA : DEFAULT_STATE;
  const packsForWorkspace = COMPANY_PACKS.filter((p) =>
    workspace === "ua" ? UA_PACK_IDS.has(p.id) : !UA_PACK_IDS.has(p.id),
  );
  const allowedBoards = BOARDS_BY_WORKSPACE[workspace];
  const boardOptions = BOARD_OPTIONS.filter((b) => allowedBoards.includes(b.id));
  const [state, setState] = useLocalStorage<ApiState>(kApi, defaultState);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(false);
  const [statusLine, setStatusLine] = useState<ReactNode>("");
  const [statusMap, setStatusMap] = useState<StatusMap>({});
  const [seen, setSeen] = useState<Set<string>>(new Set());
  const [newUrls, setNewUrls] = useState<Set<string>>(new Set());
  const [aiScores, setAiScores] = useState<Record<string, AiScore>>({});
  const [aiLoading, setAiLoading] = useState(false);
  // Jobs selected for AI scoring. Deliberately not persisted to
  // localStorage — it's a one-off action, not job state (that lives in statusMap).
  const [selectedUrls, setSelectedUrls] = useState<Set<string>>(new Set());
  const [sort, setSort] = useState<SortState>({ col: "date", dir: -1 });
  const [syncLabel, setSyncLabel] = useState<"" | "cloud" | "local">("");
  const [pageSize, setPageSize] = useState(PAGE_SIZE_STEP);

  const kvEnabledRef = useRef(false);
  const initializedRef = useRef(false);
  // Last status map seen here; what later disappears from storage was deleted.
  const lastStatusesRef = useRef<StatusMap>({});
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Hydrate localStorage-only bits on mount, then try cloud sync (B1).
  //
  // This has to stay an effect. Every tab is rendered on the server (Tabs keeps
  // inactive panels mounted under `hidden`), so reading localStorage into the
  // initial state — as SettingsModal can, being client-only — would make the
  // first client render disagree with the prerendered HTML and break hydration.
  // The one extra render pass is the price of that correctness.
  //
  // The lasting fix is to move these three onto useLocalStorage, which handles
  // SSR through useSyncExternalStore; that also means dropping the duplicated
  // setState + saveJSON writes scattered through this component, so it is a
  // deliberate follow-up rather than a drive-by change.
  /* eslint-disable react-hooks/set-state-in-effect -- see the note above */
  useEffect(() => {
    const localStatuses = loadJSON<StatusMap>(KEY_STATUS, {});
    const localSeenArr = loadJSON<string[]>(KEY_SEEN, []);
    lastStatusesRef.current = localStatuses;
    setStatusMap(localStatuses);
    setSeen(new Set(localSeenArr));
    setAiScores(loadJSON<Record<string, AiScore>>(kAi, {}));

    const cache = loadJSON<{ ts: number; jobs: Job[] } | null>(kCache, null);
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
        // Read again: the Board or the Inbox may have changed statuses while this request ran.
        const removed = mergeRemoved(loadJSON<RemovedMap>(KEY_REMOVED, {}), (data.removed || {}) as RemovedMap);
        const merged = mergeStatuses(loadJSON<StatusMap>(KEY_STATUS, {}), remoteStatuses, removed);
        saveJSON(KEY_REMOVED, removed);
        lastStatusesRef.current = merged;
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
  /* eslint-enable react-hooks/set-state-in-effect */

  // debounced PUT after any status/seen change, only when KV sync is enabled (B1)
  useEffect(() => {
    if (!initializedRef.current || !kvEnabledRef.current) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      fetch("/api/state", {
        method: "PUT",
        headers: { "Content-Type": "application/json", "x-user-id": getUserId() },
        body: JSON.stringify({ statuses: statusMap, seen: [...seen], removed: loadJSON<RemovedMap>(KEY_REMOVED, {}) }),
      }).catch(() => {});
    }, 2000);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [statusMap, seen]);

  // The Board and the Feed write the same key. Follow their writes so this
  // copy (and the KV sync below) never resurrects a card they removed.
  useEffect(
    () =>
      subscribe(KEY_STATUS, () => {
        const next = loadJSON<StatusMap>(KEY_STATUS, {});
        const removed = loadJSON<RemovedMap>(KEY_REMOVED, {});
        const tracked = trackRemoved(lastStatusesRef.current, next, removed, Date.now());
        if (tracked !== removed) saveJSON(KEY_REMOVED, tracked);
        lastStatusesRef.current = next;
        setStatusMap(next);
      }),
    [],
  );

  // IMPORTANT: saveJSON must not be called inside a setState updater —
  // React runs updaters during render, and emit() inside saveJSON
  // synchronously updates subscribers' state (BoardTab) → error
  // "Cannot update a component while rendering a different component".
  // So we compute next from the current state and save outside the updater.
  const setStatus = (
    url: string,
    status: JobStatus | "",
    snapshot?: { title?: string; company?: string; url?: string },
  ) => {
    // Start from storage, not state: another tab may have written since the last render.
    const next = { ...loadJSON<StatusMap>(KEY_STATUS, {}) };
    if (!status) delete next[url];
    else
      next[url] = {
        ...(next[url] || {}),
        ...(snapshot || {}),
        status,
        ts: Date.now(),
      };
    setStatusMap(next);
    saveJSON(KEY_STATUS, next);
  };

  const setNote = (
    url: string,
    note: string,
    followupAt: number | null,
    snapshot?: { title?: string; company?: string; url?: string },
  ) => {
    const next = { ...loadJSON<StatusMap>(KEY_STATUS, {}) };
    const cur = next[url];
    const entry: JobStatusEntry = {
      ...(cur || {}),
      ...(snapshot || {}),
      status: cur?.status ?? "star",
      ts: Date.now(),
      note: note || undefined,
      followupAt,
    };
    next[url] = entry;
    setStatusMap(next);
    saveJSON(KEY_STATUS, next);
  };

  // B4: reset pagination whenever filters, sort, or the active view change —
  // never on a fresh load() result, so "show more" state doesn't jump back
  // right when new jobs land.
  //
  // Adjusted during render rather than in an effect (the pattern React
  // documents for "state derived from a change in inputs"): an effect would
  // render the stale page once before correcting it, and setState in an effect
  // body is what react-hooks/set-state-in-effect warns about.
  // Comparing filters by reference is safe because useLocalStorage hands back
  // the same object while the stored value is unchanged.
  const paginationKey = `${state.view}|${sort.col}|${sort.dir}`;
  const [lastPaginationKey, setLastPaginationKey] = useState(paginationKey);
  const [lastFilters, setLastFilters] = useState(state.filters);
  if (paginationKey !== lastPaginationKey || state.filters !== lastFilters) {
    setLastPaginationKey(paginationKey);
    setLastFilters(state.filters);
    setPageSize(PAGE_SIZE_STEP);
  }

  const setFilters = (filters: FilterState) => setState((s) => ({ ...s, filters }));

  const setSortCol = (col: SortCol) => {
    setSort((prev) =>
      prev.col === col
        ? { col, dir: (prev.dir * -1) as 1 | -1 }
        : { col, dir: col === "date" || col === "relevance" ? -1 : 1 },
    );
  };

  // B5: split the single POST /api/jobs call into sequential batches — boards
  // as one batch, companies chunked by COMPANY_CHUNK_SIZE — so the status
  // line can report per-source progress. Jobs and errors accumulate across
  // batches; dedupeJobs runs once at the end over the full accumulated list,
  // then the rest of the flow (seen-diff, cache, breakdown) runs exactly as
  // before, just on the deduped result instead of a single raw response.
  const load = async () => {
    const companies = parseCompanyLines(state.companies);
    // Keep only the boards allowed for this workspace (localStorage state may
    // contain another workspace's boards after the split rules changed).
    const boards = state.boards.filter((b) => allowedBoards.includes(b));
    const totalSources = companies.length + boards.length;
    if (!totalSources) {
      setStatusLine(t("jobs.emptyCompanies"));
      return;
    }
    setLoading(true);

    const batches: { companies: string[]; boards: BoardSource[] }[] = [];
    if (boards.length) batches.push({ companies: [], boards });
    for (let i = 0; i < companies.length; i += COMPANY_CHUNK_SIZE) {
      batches.push({ companies: companies.slice(i, i + COMPANY_CHUNK_SIZE), boards: [] });
    }

    let doneSources = 0;
    setStatusLine(t("jobs.loadingProgress", { done: doneSources, total: totalSources }));

    const accumulatedJobs: Job[] = [];
    const accumulatedErrors: FetchError[] = [];

    for (const batch of batches) {
      try {
        const r = await fetch("/api/jobs", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(batch),
        });
        const data: { jobs: Job[]; errors: FetchError[]; error?: string } = await r.json();
        if (!r.ok) {
          throw new Error(data.error || `HTTP ${r.status}`);
        }
        accumulatedJobs.push(...data.jobs);
        if (data.errors && data.errors.length) accumulatedErrors.push(...data.errors);
      } catch (e) {
        accumulatedErrors.push({
          source: batch.boards.length ? "boards" : batch.companies.join(","),
          message: (e as Error).message,
        });
      }
      doneSources += batch.companies.length + batch.boards.length;
      setStatusLine(t("jobs.loadingProgress", { done: doneSources, total: totalSources }));
    }

    try {
      const deduped = dedupeJobs(accumulatedJobs);
      setJobs(deduped);

      // seen-tracking: mark new before merging into seen set
      const nextNew = new Set<string>();
      deduped.forEach((j) => {
        if (!seen.has(j.url)) nextNew.add(j.url);
      });
      setNewUrls(nextNew);
      const mergedSeen = new Set(seen);
      deduped.forEach((j) => mergedSeen.add(j.url));
      const trimmed = [...mergedSeen].slice(-30000);
      setSeen(new Set(trimmed));
      saveJSON(KEY_SEEN, trimmed);

      // cache without descriptions
      saveJSON(kCache, {
        // `load` only ever runs from an event handler or an effect, never during
        // render, so reading the clock here is an ordinary side effect. The rule
        // sees only that the function is declared inside a component, not where
        // it is called from.
        // eslint-disable-next-line react-hooks/purity
        ts: Date.now(),
        jobs: deduped.map((j) => ({ ...j, description: "" })),
      });

      const breakdown = computeBreakdown(deduped, state.filters);
      const newCount = nextNew.size;
      setStatusLine(
        <>
          {t("jobs.fetched", {
            count: deduped.length,
            sources: totalSources,
            newCount,
          })}
          {breakdown ? t("jobs.filteredOut", { breakdown }) : ""}
          {accumulatedErrors.length ? (
            <>
              {"\n"}
              <span className="inline-flex items-center gap-1.5">
                <TriangleAlert size={13} className="inline shrink-0" />{" "}
                {t("jobs.fetchErrorsHeader")}
              </span>
              {"\n"}
              {accumulatedErrors.map((e) => `${e.source} — ${e.message}`).join("\n")}
            </>
          ) : (
            ""
          )}
        </>,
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

  // Jobs that belong to the active workspace (UA vs global) — then flow through
  // the usual view/filter pipeline.
  const workspaceJobs = useMemo(
    () => jobs.filter((j) => belongsToWorkspace(j, workspace)),
    [jobs, workspace],
  );

  const filteredJobs = useMemo(() => {
    return workspaceJobs.filter((j) => {
      const st = statusMap[j.url]?.status;
      if (state.view === "hidden") return st === "hidden";
      if (st === "hidden") return false;
      if (state.view === "star") return st === "star";
      if (state.view === "applied") return !!st && APPLIED_STATUSES.includes(st);
      if (state.view === "new")
        return newUrls.has(j.url) && filterReason(j, state.filters) === null;
      return filterReason(j, state.filters) === null;
    });
  }, [workspaceJobs, statusMap, state.view, state.filters, newUrls]);

  // Count the intersection with filteredJobs, not selectedUrls.size: the button
  // counter must match what actually goes into the request.
  const selectedCount = useMemo(
    () => filteredJobs.reduce((n, j) => n + (selectedUrls.has(j.url) ? 1 : 0), 0),
    [filteredJobs, selectedUrls],
  );

  const toggleSelect = (url: string) => {
    setSelectedUrls((prev) => {
      const next = new Set(prev);
      if (next.has(url)) next.delete(url);
      else next.add(url);
      return next;
    });
  };

  const toggleSelectMany = (urls: string[], checked: boolean) => {
    setSelectedUrls((prev) => {
      const next = new Set(prev);
      urls.forEach((u) => (checked ? next.add(u) : next.delete(u)));
      return next;
    });
  };

  const runAiScore = async () => {
    // Score only what the user checked. Take from
    // filteredJobs so a selection later hidden by a filter doesn't go into the request.
    const picked = filteredJobs.filter((j) => selectedUrls.has(j.url));
    if (!picked.length) {
      setStatusLine(t("jobs.noSelection"));
      return;
    }
    if (picked.length > MAX_AI_JOBS) {
      setStatusLine(t("jobs.tooManySelected", { max: MAX_AI_JOBS, n: picked.length }));
      return;
    }
    setAiLoading(true);
    setStatusLine(t("jobs.scoring"));
    try {
      const payload = picked.map((j) => ({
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
      if (!r.ok) throw new Error(data.error || `HTTP ${r.status}`);
      const scores: AiScore[] = data.scores || [];
      setAiScores((prev) => {
        const next = { ...prev };
        scores.forEach((s) => {
          next[s.url] = s;
        });
        saveJSON(kAi, next);
        return next;
      });
      // Successfully scored ones are removed from the selection so a repeat click
      // doesn't pay for them again; failed ones stay checked for a retry.
      const scoredUrls = new Set(scores.map((s) => s.url));
      setSelectedUrls((prev) => new Set([...prev].filter((u) => !scoredUrls.has(u))));
      setStatusLine(
        <span className="inline-flex items-center gap-1.5">
          <Sparkles size={13} className="inline shrink-0" />{" "}
          {t("jobs.scored", { count: scores.length })}
        </span>,
      );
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

  const addPack = (lines: string[]) => {
    setState((s) => {
      const existing = parseCompanyLines(s.companies);
      const toAdd = lines.filter((l) => !existing.includes(l));
      if (!toAdd.length) return s;
      const companies = s.companies.trimEnd() + "\n" + toAdd.join("\n") + "\n";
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
    <SidebarLayout
      sidebar={
      <Panel
        title={t("jobs.searchTitle")}
        className={SIDEBAR_PANEL_CLASS}
        bodyClassName={SIDEBAR_BODY_CLASS}
        footer={
          <PanelFooter
            start={
              statusLine ? (
                <div className="text-[12.5px] whitespace-pre-wrap text-(--muted)">{statusLine}</div>
              ) : null
            }
            end={
              <Button disabled={loading} onClick={load}>
                <Zap /> {t("jobs.load")}
              </Button>
            }
          />
        }
      >
        {marketSwitch}
        <section>
          <h3 className="mb-2 text-[12px] font-semibold text-(--muted)">{t("jobs.companiesTitle")}</h3>
          <div className="mb-3.5">
            <Label className="mb-1.5" htmlFor={`${fid}-companies`}>{t("jobs.companiesLabel")}</Label>
            <Textarea
              id={`${fid}-companies`}
              value={state.companies}
              onChange={(e) => setState((s) => ({ ...s, companies: e.target.value }))}
              className="min-h-[110px] resize-y"
            />
          </div>
          <div className="mb-3 flex flex-wrap gap-2">
            {packsForWorkspace.map((pack) => (
              <Button
                key={pack.id}
                type="button"
                variant="outline"
                size="sm"
                onClick={() => addPack(pack.lines)}
                className="text-xs"
              >
                + {t(pack.labelKey)}
              </Button>
            ))}
          </div>
          <details className="text-xs text-(--muted)">
            <summary className="cursor-pointer select-none">{t("jobs.formatsSummary")}</summary>
            <div className="mt-1.5" dangerouslySetInnerHTML={{ __html: t("jobs.formatsNoteHtml") }} />
          </details>
          <CompanyProbe onAdd={addCompany} />
        </section>

        <section className="mt-4 border-t border-dashed pt-4" style={{ borderColor: "var(--border)" }}>
          <Label className="mb-1.5">{t("jobs.boardsLabel")}</Label>
          <div className="flex flex-wrap gap-4">
            {boardOptions.map((b) => (
              <Label key={b.id} className="cursor-pointer font-semibold">
                <Checkbox
                  checked={state.boards.includes(b.id)}
                  onCheckedChange={() => toggleBoard(b.id)}
                />
                {b.label}
              </Label>
            ))}
          </div>
        </section>

        <section className="mt-4 border-t border-dashed pt-4" style={{ borderColor: "var(--border)" }}>
          <h3 className="mb-2 text-[12px] font-semibold text-(--muted)">{t("filters.title")}</h3>
          <Filters value={state.filters} onChange={setFilters} />
        </section>
      </Panel>
      }
    >

      <Panel
        title={t("jobs.resultsTitle")}
        stickyFooter={filteredJobs.length > 0}
        footer={
          <PanelFooter
            start={
              <>
                {selectedCount ? (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setSelectedUrls(new Set())}
                    className="text-(--muted)"
                  >
                    {t("jobs.clearSelection")}
                  </Button>
                ) : null}
                <Select
                  value={state.view}
                  onValueChange={(v) => setState((s) => ({ ...s, view: v as ViewMode }))}
                >
                  <SelectTrigger size="sm" aria-label={t("jobs.viewLabel")}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t("jobs.view.all")}</SelectItem>
                    <SelectItem value="new">{t("jobs.view.new")}</SelectItem>
                    <SelectItem value="star">{t("jobs.view.star")}</SelectItem>
                    <SelectItem value="applied">{t("jobs.view.applied")}</SelectItem>
                    <SelectItem value="hidden">{t("jobs.view.hidden")}</SelectItem>
                  </SelectContent>
                </Select>
                <span className="text-xs text-(--muted)">
                  {workspaceJobs.length
                    ? t("jobs.shown", { n: filteredJobs.length, m: workspaceJobs.length })
                    : ""}
                </span>
                {syncLabel ? (
                  <span className="inline-flex items-center gap-1 text-xs text-(--muted)">
                    {syncLabel === "cloud" ? (
                      <>
                        <Cloud size={12} className="inline shrink-0" /> {t("jobs.syncCloud")}
                      </>
                    ) : (
                      t("jobs.syncLocal")
                    )}
                  </span>
                ) : null}
              </>
            }
            end={
              <Button disabled={aiLoading || selectedCount === 0} onClick={runAiScore}>
                <Sparkles />{" "}
                {aiLoading
                  ? t("jobs.scoring")
                  : selectedCount
                    ? t("jobs.aiScoreSelected", { n: selectedCount })
                    : t("jobs.aiScoreButton")}
              </Button>
            }
          />
        }
      >
        {workspaceJobs.length > 0 && !filteredJobs.length ? (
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
            pageSize={pageSize}
            onShowMore={() => setPageSize((p) => p + PAGE_SIZE_STEP)}
            selectedUrls={selectedUrls}
            onToggleSelect={toggleSelect}
            onToggleSelectMany={toggleSelectMany}
          />
        )}
      </Panel>
    </SidebarLayout>
  );
}

// Wrapper with the 🇺🇦 Ukrainian / 🌍 Global switcher. Each workspace is a
// separate JobsWorkspace instance; key={ws} forces a remount so all state is
// re-read from the workspace's suffixed keys.
const WORKSPACES: Workspace[] = ["global", "ua"];

export function JobsTab() {
  const { t } = useI18n();
  const [ws, setWs] = useLocalStorage<Workspace>(KEY_WORKSPACE, "global");
  const active = WORKSPACES.includes(ws) ? ws : "global";

  const marketSwitch = (
    <div className="mb-3.5 flex items-center gap-2">
      <span className="text-[12px] font-semibold text-(--muted)">{t("jobs.market")}</span>
      <div role="group" aria-label={t("jobs.market")} className="inline-flex overflow-hidden rounded-lg border border-(--border)">
        {WORKSPACES.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={active === id}
            onClick={() => setWs(id)}
            className={cn(
              "px-3 py-1 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-(--accent)",
              active === id ? "bg-(--chip) text-(--fg)" : "text-(--muted) hover:text-(--fg)",
            )}
          >
            {t(id === "ua" ? "jobs.ws.ua" : "jobs.ws.global")}
          </button>
        ))}
      </div>
    </div>
  );

  return <JobsWorkspace key={active} workspace={active} marketSwitch={marketSwitch} />;
}
