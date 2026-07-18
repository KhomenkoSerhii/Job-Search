"use client";

import { useMemo, useState, type ReactNode } from "react";
import { ArrowLeftRight, Check, Copy, ExternalLink, Globe, TriangleAlert, Zap } from "lucide-react";
import { useLocalStorage, loadJSON } from "@/hooks/useLocalStorage";
import { useI18n } from "@/hooks/useI18n";
import {
  PLATFORMS,
  DATE_LABEL,
  ENGINES,
  buildQuery,
  buildDiagnosticQuery,
  countWords,
  effectiveDate,
} from "@/lib/google-query";

const KEY = "jobSearchBuilder.v1";
const KEY_OPENED = "jobSearchBuilder.opened.v1";
const KEY_API = "jobSearchBuilder.api.v1";
const DEFAULT_ON = ["ashby"];

interface GoogleState {
  keywords: string;
  location: string;
  date: string;
  exclude: string;
  intitle: boolean;
  expandLoc: boolean;
  combined: boolean;
  selected: string[];
}

const DEFAULT_STATE: GoogleState = {
  keywords:
    '"frontend engineer" OR "react developer" OR "typescript" OR "next.js" OR "Software Engineer" OR "Frontend Developer" ',
  location: '"remote" (EU OR EMEA OR Europe)',
  date: "qdr:d3",
  exclude: "-intern -internship",
  intitle: false,
  expandLoc: false,
  combined: true,
  selected: DEFAULT_ON,
};

function openedLabel(
  ts: number | undefined,
  t: (key: string, vars?: Record<string, string | number>) => string,
  locale: string,
): string {
  if (!ts) return "";
  const d = new Date(ts);
  const today = d.toDateString() === new Date().toDateString();
  const when = today
    ? t("google.openedToday", {
        time: d.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" }),
      })
    : d.toLocaleDateString(locale);
  return when;
}

function LinkRow({
  tag,
  query,
  openKey,
  engines = true,
  muted = false,
  onOpen,
  openedAt,
}: {
  tag: ReactNode;
  query: string;
  openKey: string;
  engines?: boolean;
  muted?: boolean;
  onOpen: (key: string) => void;
  openedAt: number | undefined;
}) {
  const { t, lang } = useI18n();
  const [copied, setCopied] = useState(false);
  const url = ENGINES.google(query);
  const locale = lang === "uk" ? "uk" : "en-GB";

  return (
    <div className="flex items-center gap-2.5 rounded-[9px] border border-(--border) bg-(--bg) px-3 py-2.5">
      <span
        className={
          "inline-flex min-w-[82px] items-center gap-1 text-[11px] font-bold " +
          (muted ? "text-(--muted)" : "text-(--accent)")
        }
      >
        {tag}
      </span>
      <a
        href={url}
        target="_blank"
        rel="noopener"
        onClick={() => setTimeout(() => onOpen(openKey), 0)}
        className="flex-1 min-w-0 truncate text-[12.5px] break-all text-(--fg) hover:underline"
      >
        {query}
      </a>
      {openedAt ? (
        <span className="inline-flex items-center gap-1 whitespace-nowrap text-[11px] text-(--ok)">
          <Check size={12} className="inline shrink-0" /> {openedLabel(openedAt, t, locale)}
        </span>
      ) : null}
      {engines ? (
        <>
          <a
            href={ENGINES.bing(query)}
            target="_blank"
            rel="noopener"
            title={t("google.bingTitle")}
            className="shrink-0 text-[11px] text-(--muted) hover:underline"
          >
            {t("google.bing")}
          </a>
          <a
            href={ENGINES.ddg(query)}
            target="_blank"
            rel="noopener"
            title={t("google.ddgTitle")}
            className="shrink-0 text-[11px] text-(--muted) hover:underline"
          >
            {t("google.ddg")}
          </a>
        </>
      ) : null}
      <button
        type="button"
        title={t("google.copyLinkTitle")}
        onClick={() => {
          navigator.clipboard.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        }}
        className="inline-flex shrink-0 cursor-pointer items-center rounded-[7px] border border-(--border) bg-(--card) px-2.5 py-1 text-xs font-semibold text-(--fg)"
      >
        {copied ? (
          <Check size={13} className="inline shrink-0" />
        ) : (
          <Copy size={13} className="inline shrink-0" />
        )}
      </button>
    </div>
  );
}

export function GoogleTab() {
  const { t } = useI18n();
  const [state, setState] = useLocalStorage<GoogleState>(KEY, DEFAULT_STATE);
  const [openedLog, setOpenedLog] = useLocalStorage<Record<string, number>>(
    KEY_OPENED,
    {},
  );

  const DATE_OPTIONS: { value: string; label: string }[] = [
    { value: "", label: t("google.date.any") },
    { value: "qdr:d", label: t("google.date.24h") },
    { value: "qdr:d3", label: t("google.date.3d") },
    { value: "qdr:w", label: t("google.date.week") },
    { value: "qdr:m", label: t("google.date.month") },
  ];

  const markOpened = (key: string) =>
    setOpenedLog((prev) => ({ ...prev, [key]: Date.now() }));

  const selectedPlatforms = useMemo(
    () => PLATFORMS.filter((p) => state.selected.includes(p.id)),
    [state.selected],
  );
  const combined = state.combined && selectedPlatforms.length > 1;

  const buildOpts = (dateCode: string) => ({
    keywords: state.keywords,
    intitleOnly: state.intitle,
    expandLoc: state.expandLoc,
    location: state.location,
    exclude: state.exclude,
    dateCode,
  });

  const togglePlatform = (id: string) => {
    setState((prev) => {
      const on = prev.selected.includes(id);
      return {
        ...prev,
        selected: on
          ? prev.selected.filter((x) => x !== id)
          : [...prev.selected, id],
      };
    });
  };

  const openAll = () => {
    if (!selectedPlatforms.length) {
      alert(t("google.noPlatform"));
      return;
    }
    if (combined) {
      const q = buildQuery(
        selectedPlatforms.map((p) => p.site),
        buildOpts(state.date),
      );
      window.open(ENGINES.google(q), "_blank");
      markOpened("combined");
      return;
    }
    selectedPlatforms.forEach((p) => {
      const ed = effectiveDate(p.idx, state.date);
      window.open(ENGINES.google(buildQuery([p.site], buildOpts(ed.chosen))), "_blank");
      markOpened("pf:" + p.id);
    });
  };

  const syncKeywordsFromApi = () => {
    const apiState = loadJSON<{ keywords?: string }>(KEY_API, {});
    const raw = apiState.keywords ?? "";
    const terms = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!terms.length) return;
    const keywords = terms
      .map((term) => (term.includes(" ") || term.includes(".") ? `"${term}"` : term))
      .join(" OR ");
    setState((prev) => ({ ...prev, keywords }));
  };

  let combinedQuery = "";
  if (combined) {
    combinedQuery = buildQuery(
      selectedPlatforms.map((p) => p.site),
      buildOpts(state.date),
    );
  }

  return (
    <div>
      <div className="mb-4.5 rounded-[14px] border border-(--border) bg-(--card) p-4.5 pb-5">
        <h2 className="mb-3.5 text-[13px] font-semibold tracking-wide text-(--muted) uppercase">
          {t("google.paramsTitle")}
        </h2>
        <div className="mb-3.5">
          <label className="mb-1.5 block text-[13px] font-semibold">
            {t("google.keywordsLabel")}{" "}
            <button
              type="button"
              onClick={syncKeywordsFromApi}
              title={t("google.syncFromFiltersTitle")}
              className="ml-2 inline-flex cursor-pointer items-center gap-1 rounded-[7px] border border-(--border) bg-(--card) px-2.5 py-1 text-xs font-semibold"
            >
              <ArrowLeftRight size={12} className="inline shrink-0" /> {t("google.syncFromFilters")}
            </button>
          </label>
          <textarea
            value={state.keywords}
            onChange={(e) => setState((s) => ({ ...s, keywords: e.target.value }))}
            className="min-h-[54px] w-full resize-y rounded-[9px] border border-(--border) bg-(--bg) px-3 py-2.5 text-sm text-(--fg)"
          />
        </div>
        <div className="mb-3.5 flex flex-wrap gap-3.5">
          <div className="min-w-[200px] flex-1">
            <label className="mb-1.5 block text-[13px] font-semibold">
              {t("google.excludeLabel")}
            </label>
            <input
              type="text"
              value={state.exclude}
              onChange={(e) => setState((s) => ({ ...s, exclude: e.target.value }))}
              placeholder='-intern -staff -"qa engineer"'
              className="w-full rounded-[9px] border border-(--border) bg-(--bg) px-3 py-2.5 text-sm text-(--fg)"
            />
          </div>
          <div className="min-w-[200px] flex-1">
            <label className="mb-1.5 block text-[13px] font-semibold">
              {t("google.locationLabel")}
            </label>
            <input
              type="text"
              value={state.location}
              onChange={(e) => setState((s) => ({ ...s, location: e.target.value }))}
              className="w-full rounded-[9px] border border-(--border) bg-(--bg) px-3 py-2.5 text-sm text-(--fg)"
            />
          </div>
          <div className="min-w-[200px] flex-1">
            <label className="mb-1.5 block text-[13px] font-semibold">
              {t("google.dateLabel")}
            </label>
            <select
              value={state.date}
              onChange={(e) => setState((s) => ({ ...s, date: e.target.value }))}
              className="w-full rounded-[9px] border border-(--border) bg-(--bg) px-3 py-2.5 text-sm text-(--fg)"
            >
              {DATE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
        </div>
        <div className="flex flex-wrap gap-4">
          <label className="inline-flex items-center gap-2 text-[13px] font-semibold">
            <input
              type="checkbox"
              checked={state.intitle}
              onChange={(e) => setState((s) => ({ ...s, intitle: e.target.checked }))}
            />
            {t("google.intitleLabel")}
          </label>
          <label className="inline-flex items-center gap-2 text-[13px] font-semibold">
            <input
              type="checkbox"
              checked={state.expandLoc}
              onChange={(e) => setState((s) => ({ ...s, expandLoc: e.target.checked }))}
            />
            {t("google.expandLocLabel")}
          </label>
          <label className="inline-flex items-center gap-2 text-[13px] font-semibold">
            <input
              type="checkbox"
              checked={state.combined}
              onChange={(e) => setState((s) => ({ ...s, combined: e.target.checked }))}
            />
            {t("google.combinedLabel")}
          </label>
        </div>
        <div className="mt-2.5 inline-flex flex-wrap items-center gap-1 text-xs text-(--muted)">
          {t("google.dateNotePrefix")} <b>after:</b> {t("google.dateNoteSuffix")}{" "}
          <Zap size={12} className="inline shrink-0" /> {t("tabs.jobs")}.
        </div>
      </div>

      <div className="mb-4.5 rounded-[14px] border border-(--border) bg-(--card) p-4.5 pb-5">
        <h2 className="mb-3.5 text-[13px] font-semibold tracking-wide text-(--muted) uppercase">
          {t("google.platformsTitle")}
        </h2>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-2">
          {PLATFORMS.map((p) => {
            const on = state.selected.includes(p.id);
            return (
              <label
                key={p.id}
                className="flex cursor-pointer items-start gap-2.5 rounded-[10px] border border-(--border) bg-(--bg) px-3 py-2.5 hover:border-(--accent)"
              >
                <input
                  type="checkbox"
                  checked={on}
                  onChange={() => togglePlatform(p.id)}
                  className="mt-0.5 h-4 w-4 accent-(--accent)"
                />
                <span>
                  <span className="block text-[13.5px] font-semibold">{p.name}</span>
                  <span className="block text-[11px] text-(--muted)">
                    site:{p.site}
                  </span>
                  <span
                    className={
                      "block text-[11px] " +
                      (p.warn ? "text-[#d97706]" : "text-(--muted)")
                    }
                  >
                    {p.note}
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </div>

      <div className="mb-4.5 rounded-[14px] border border-(--border) bg-(--card) p-4.5 pb-5">
        <h2 className="mb-3.5 text-[13px] font-semibold tracking-wide text-(--muted) uppercase">
          {t("google.actionTitle")}
        </h2>
        <div className="mt-1 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={openAll}
            className="inline-flex cursor-pointer items-center gap-1.5 rounded-[9px] border border-(--accent) bg-(--accent) px-3.5 py-2 text-[13px] font-semibold text-(--accent-fg)"
          >
            <ExternalLink size={14} className="inline shrink-0" /> {t("google.openAll")}
          </button>
          <span className="text-xs text-(--muted)">{t("google.orClickBelow")}</span>
        </div>

        <div className="mt-4 flex flex-col gap-2">
          {selectedPlatforms.length === 0 ? null : (
            <>
              {combined ? (
                <>
                  <LinkRow
                    tag={
                      <>
                        <Globe size={12} className="inline shrink-0" /> {t("google.combinedLabel")}
                      </>
                    }
                    query={combinedQuery}
                    openKey="combined"
                    onOpen={markOpened}
                    openedAt={openedLog["combined"]}
                  />
                  {countWords(combinedQuery) > 32 ? (
                    <div className="inline-flex items-center gap-1.5 text-xs text-(--muted)">
                      <TriangleAlert size={13} className="inline shrink-0" />{" "}
                      {t("google.wordsWarning", { n: countWords(combinedQuery) })}
                    </div>
                  ) : null}
                </>
              ) : null}

              {selectedPlatforms.map((p) => {
                const ed = effectiveDate(p.idx, state.date);
                const q = buildQuery([p.site], buildOpts(ed.chosen));
                return (
                  <div key={p.id} className="flex flex-col gap-2">
                    <LinkRow
                      tag={p.name}
                      query={q}
                      openKey={"pf:" + p.id}
                      onOpen={markOpened}
                      openedAt={openedLog["pf:" + p.id]}
                    />
                    {ed.relaxed && !combined ? (
                      <>
                        <div className="inline-flex items-center gap-1.5 text-xs text-(--muted)">
                          <TriangleAlert size={13} className="inline shrink-0" />{" "}
                          {t("google.weakIndexWarning", {
                            name: p.name,
                            date: DATE_LABEL[ed.chosen],
                            fallback: DATE_LABEL[ed.date],
                          })}
                        </div>
                        <LinkRow
                          tag={t("google.fallbackTag")}
                          query={buildQuery([p.site], buildOpts(ed.date))}
                          openKey={"alt:" + p.id}
                          engines={false}
                          muted
                          onOpen={markOpened}
                          openedAt={openedLog["alt:" + p.id]}
                        />
                      </>
                    ) : null}
                    {!combined ? (
                      <LinkRow
                        tag={t("google.diagnosticTag")}
                        query={buildDiagnosticQuery(p.site, state.keywords)}
                        openKey={"diag:" + p.id}
                        engines={false}
                        muted
                        onOpen={markOpened}
                        openedAt={openedLog["diag:" + p.id]}
                      />
                    ) : null}
                  </div>
                );
              })}
            </>
          )}
        </div>
      </div>

      <div className="mb-4.5 rounded-[14px] border border-(--border) bg-(--card) p-4.5 pb-5">
        <h2 className="mb-3.5 text-[13px] font-semibold tracking-wide text-(--muted) uppercase">
          {t("google.apiTitle")}
        </h2>
        <div className="text-[13px] leading-relaxed text-(--muted)">
          {t("google.apiTextPrefix")} <b>{t("tabs.jobs")}</b> — {t("google.apiTextSuffix")}
        </div>
      </div>
    </div>
  );
}
