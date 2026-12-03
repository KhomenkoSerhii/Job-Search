"use client";

import { useId, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import {
  ArrowLeftRight,
  Check,
  Copy,
  ExternalLink,
  Globe,
  TriangleAlert,
  Zap,
} from "lucide-react";
import { useLocalStorage, loadJSON } from "@/hooks/useLocalStorage";
import { useI18n } from "@/hooks/useI18n";
import {
  PLATFORMS,
  DATE_LABEL,
  ENGINES,
  buildQuery,
  buildDiagnosticQuery,
  countWords,
  MAX_QUERY_WORDS,
  effectiveDate,
} from "@/lib/google-query";
import { Panel, PanelFooter } from "@/components/layout/Panel";
import {
  SidebarLayout,
  SIDEBAR_PANEL_CLASS,
  SIDEBAR_BODY_CLASS,
} from "@/components/layout/SidebarLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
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

// The first part keeps the plain key, so earlier "opened" marks still apply.
const partKey = (key: string, i: number) => (i ? `${key}:${i + 1}` : key);
const noSubscription = () => () => {};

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
        time: d.toLocaleTimeString(locale, {
          hour: "2-digit",
          minute: "2-digit",
        }),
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
    <div className="flex items-center gap-2.5 rounded-[9px] card-surface px-3 py-2.5">
      <span
        className={
          "inline-flex min-w-[82px] items-center gap-1 text-[11px] font-bold " +
          (muted ? "text-(--muted)" : "text-(--accent-text)")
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
          <Check size={12} className="inline shrink-0" />{" "}
          {openedLabel(openedAt, t, locale)}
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
      <Button
        variant="outline"
        size="icon"
        title={t("google.copyLinkTitle")}
        onClick={() => {
          navigator.clipboard.writeText(url);
          setCopied(true);
          setTimeout(() => setCopied(false), 1200);
        }}
        className="size-8 shrink-0"
      >
        {copied ? (
          <Check size={13} className="inline shrink-0" />
        ) : (
          <Copy size={13} className="inline shrink-0" />
        )}
      </Button>
    </div>
  );
}

/** A clearly visible warning that the combined query is too long, with the way out. */
function TooLongNotice({ words, onSplit, compact = false }: { words: number; onSplit: () => void; compact?: boolean }) {
  const { t } = useI18n();
  return (
    <div
      role="alert"
      className="flex flex-col gap-2 rounded-[10px] border border-amber-500/60 bg-amber-500/15 p-3 text-[13px] text-(--fg) shadow-sm"
    >
      <div className="flex items-start gap-2">
        <TriangleAlert size={16} className="mt-0.5 shrink-0 text-amber-600" aria-hidden />
        <div>
          <div className="font-semibold">{t("google.tooLongTitle", { n: words })}</div>
          {compact ? null : <div className="mt-0.5">{t("google.tooLongBody")}</div>}
        </div>
      </div>
      <Button type="button" size="sm" variant="outline" className="self-start" onClick={onSplit}>
        {t("google.splitAction")}
      </Button>
    </div>
  );
}

/** A query row, with a warning when Google would ignore the end of it. */
function QueryRows({
  tag,
  queries,
  openKey,
  openedLog,
  onSplit,
  ...row
}: {
  tag: ReactNode;
  queries: string[];
  openKey: string;
  openedLog: Record<string, number>;
  engines?: boolean;
  muted?: boolean;
  onOpen: (key: string) => void;
  /** Offered when the query is too long: search each platform separately instead. */
  onSplit?: () => void;
}) {
  const { t } = useI18n();
  const longest = Math.max(...queries.map(countWords));
  const tooLong = longest > MAX_QUERY_WORDS;
  return (
    <>
      {tooLong && onSplit ? <TooLongNotice words={longest} onSplit={onSplit} /> : null}
      {queries.map((query, i) => {
        const key = partKey(openKey, i);
        return (
          <LinkRow
            key={key}
            {...row}
            tag={queries.length > 1 ? <>{tag} {i + 1}/{queries.length}</> : tag}
            query={query}
            openKey={key}
            openedAt={openedLog[key]}
          />
        );
      })}
      {tooLong && !onSplit ? (
        <div className="inline-flex items-center gap-1.5 text-xs text-(--muted)">
          <TriangleAlert size={13} className="inline shrink-0" />{" "}
          {t("google.wordsWarning", { n: longest })}
        </div>
      ) : null}
    </>
  );
}

export function GoogleTab() {
  const { t } = useI18n();
  const fid = useId();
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

  // The page is prerendered at build time, so queries get their after: date only
  // once hydrated; a build-day date in the HTML would not match the visit day.
  const hydrated = useSyncExternalStore(noSubscription, () => true, () => false);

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
    noDate: !hydrated,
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

  const combinedQueries = combined
    ? [buildQuery(selectedPlatforms.flatMap((p) => p.sites), buildOpts(state.date))]
    : [];

  // Every search to run, in order. A browser opens one tab per click (the rest is
  // blocked as pop-ups), so the button opens them one by one.
  const searches = combined
    ? combinedQueries.map((q, i) => ({ key: partKey("combined", i), q }))
    : selectedPlatforms.flatMap((p) =>
        [buildQuery(p.sites, buildOpts(effectiveDate(p.idx, state.date).chosen))].map((q, i) => ({ key: partKey("pf:" + p.id, i), q })),
      );
  const signature = searches.map((s) => s.q).join("\n");
  // Position of the next search; starts over whenever the searches change.
  const [cursor, setCursor] = useState({ signature: "", next: 0 });
  const next = cursor.signature === signature ? cursor.next : 0;

  const openAll = () => {
    if (!searches.length) {
      alert(t("google.noPlatform"));
      return;
    }
    const { key, q } = searches[next];
    window.open(ENGINES.google(q), "_blank");
    markOpened(key);
    setCursor({ signature, next: (next + 1) % searches.length });
  };
  const combinedWords = combined ? countWords(combinedQueries[0] ?? "") : 0;
  const splitSearch = () => setState((s) => ({ ...s, combined: false }));
  const openLabel =
    searches.length < 2
      ? t("google.openAll")
      : t(next ? "google.openNext" : "google.openFirst", { n: next + 1, total: searches.length });

  const syncKeywordsFromApi = () => {
    const apiState = loadJSON<{ keywords?: string }>(KEY_API, {});
    const raw = apiState.keywords ?? "";
    const terms = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!terms.length) return;
    const keywords = terms
      .map((term) =>
        term.includes(" ") || term.includes(".") ? `"${term}"` : term,
      )
      .join(" OR ");
    setState((prev) => ({ ...prev, keywords }));
  };

  return (
    <SidebarLayout
      sidebar={
        <Panel
          title={t("google.searchTitle")}
          className={SIDEBAR_PANEL_CLASS}
          bodyClassName={SIDEBAR_BODY_CLASS}
          footer={
            <>
            {combinedWords > MAX_QUERY_WORDS ? (
              <div className="mb-3">
                <TooLongNotice words={combinedWords} onSplit={splitSearch} compact />
              </div>
            ) : null}
            <PanelFooter
              start={
                <span className="text-xs text-(--muted)">
                  {t("google.orClickBelow")}
                </span>
              }
              end={
                <Button onClick={openAll}>
                  <ExternalLink size={14} className="inline shrink-0" />{" "}
                  {openLabel}
                </Button>
              }
            />
            </>
          }
        >
          <section>
            <h3 className="mb-2 text-[12px] font-semibold text-(--muted)">
              {t("google.paramsTitle")}
            </h3>
            <div className="mb-3.5">
              <Label className="mb-1.5 flex-wrap" htmlFor={`${fid}-keywords`}>
                <span id={`${fid}-keywords-label`}>{t("google.keywordsLabel")}</span>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={syncKeywordsFromApi}
                  title={t("google.syncFromFiltersTitle")}
                  className="h-7 text-xs"
                >
                  <ArrowLeftRight size={12} className="inline shrink-0" />{" "}
                  {t("google.syncFromFilters")}
                </Button>
              </Label>
              <Textarea
                id={`${fid}-keywords`}
                aria-labelledby={`${fid}-keywords-label`}
                value={state.keywords}
                onChange={(e) =>
                  setState((s) => ({ ...s, keywords: e.target.value }))
                }
                className="min-h-[54px] resize-y"
              />
            </div>
            <div className="mb-3.5 flex flex-col gap-3.5">
              <div className="min-w-0">
                <Label className="mb-1.5" htmlFor={`${fid}-exclude`}>{t("google.excludeLabel")}</Label>
                <Input
                  id={`${fid}-exclude`}
                  type="text"
                  value={state.exclude}
                  onChange={(e) =>
                    setState((s) => ({ ...s, exclude: e.target.value }))
                  }
                  placeholder='-intern -staff -"qa engineer"'
                />
              </div>
              <div className="min-w-0">
                <Label className="mb-1.5" htmlFor={`${fid}-location`}>{t("google.locationLabel")}</Label>
                <Input
                  id={`${fid}-location`}
                  type="text"
                  value={state.location}
                  onChange={(e) =>
                    setState((s) => ({ ...s, location: e.target.value }))
                  }
                />
              </div>
              <div className="min-w-0">
                <Label className="mb-1.5" id={`${fid}-date-label`} htmlFor={`${fid}-date`}>{t("google.dateLabel")}</Label>
                <Select
                  value={state.date || "any"}
                  onValueChange={(v) =>
                    setState((s) => ({ ...s, date: v === "any" ? "" : v }))
                  }
                >
                  <SelectTrigger
                    id={`${fid}-date`}
                    aria-labelledby={`${fid}-date-label ${fid}-date`}
                    className="w-full"
                  >
                    <SelectValue>
                      {DATE_OPTIONS.find((o) => o.value === state.date)?.label}
                    </SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    {DATE_OPTIONS.map((o) => (
                      <SelectItem
                        key={o.value || "any"}
                        value={o.value || "any"}
                      >
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex flex-wrap gap-4">
              <Label className="cursor-pointer font-semibold">
                <Checkbox
                  checked={state.intitle}
                  onCheckedChange={(c) =>
                    setState((s) => ({ ...s, intitle: c === true }))
                  }
                />
                {t("google.intitleLabel")}
              </Label>
              <Label className="cursor-pointer font-semibold">
                <Checkbox
                  checked={state.expandLoc}
                  onCheckedChange={(c) =>
                    setState((s) => ({ ...s, expandLoc: c === true }))
                  }
                />
                {t("google.expandLocLabel")}
              </Label>
              <Label className="cursor-pointer font-semibold">
                <Checkbox
                  checked={state.combined}
                  onCheckedChange={(c) =>
                    setState((s) => ({ ...s, combined: c === true }))
                  }
                />
                {t("google.combinedLabel")}
              </Label>
            </div>
            <details className="mt-2.5 text-xs text-(--muted)">
              <summary className="cursor-pointer select-none">
                {t("google.dateNoteSummary")}
              </summary>
              <div className="mt-1.5">
                {t("google.dateNotePrefix")} <b>after:</b>{" "}
                {t("google.dateNoteSuffix")}{" "}
                <Zap size={12} className="inline shrink-0" /> {t("views.jobs")}.
              </div>
            </details>
          </section>
        </Panel>
      }
    >
      <div className="flex min-w-0 flex-col gap-4.5">
        <Panel title={t("google.platformsTitle")}>
          <div className="grid gap-2.5 sm:grid-cols-2 xl:grid-cols-3">
            {PLATFORMS.map((p) => {
              const on = state.selected.includes(p.id);
              return (
                <label
                  key={p.id}
                  className="flex cursor-pointer items-start gap-2.5 card-surface rounded-[10px] px-3 py-2.5 hover:border-(--accent)"
                >
                  <Checkbox
                    checked={on}
                    onCheckedChange={() => togglePlatform(p.id)}
                    className="mt-0.5"
                  />
                  <span>
                    <span className="block text-[13.5px] font-semibold">
                      {p.name}
                    </span>
                    <span className="block text-[11px] text-(--muted)">
                      {p.sites.map((s) => "site:" + s).join(" · ")}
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
        </Panel>
        <Panel title={t("google.actionTitle")}>
          <div className="flex flex-col gap-2">
            {selectedPlatforms.length === 0 ? null : (
              <>
                {combined ? (
                  <QueryRows
                    tag={
                      <>
                        <Globe size={12} className="inline shrink-0" />{" "}
                        {t("google.combinedLabel")}
                      </>
                    }
                    queries={combinedQueries}
                    openKey="combined"
                    openedLog={openedLog}
                    onOpen={markOpened}
                    onSplit={splitSearch}
                  />
                ) : null}

                {selectedPlatforms.map((p) => {
                  const ed = effectiveDate(p.idx, state.date);
                  return (
                    <div key={p.id} className="flex flex-col gap-2">
                      <QueryRows
                        tag={p.name}
                        queries={[buildQuery(p.sites, buildOpts(ed.chosen))]}
                        openKey={"pf:" + p.id}
                        openedLog={openedLog}
                        onOpen={markOpened}
                      />
                      {ed.relaxed && !combined ? (
                        <>
                          <div className="inline-flex items-center gap-1.5 text-xs text-(--muted)">
                            <TriangleAlert
                              size={13}
                              className="inline shrink-0"
                            />{" "}
                            {t("google.weakIndexWarning", {
                              name: p.name,
                              date: DATE_LABEL[ed.chosen],
                              fallback: DATE_LABEL[ed.date],
                            })}
                          </div>
                          <QueryRows
                            tag={t("google.fallbackTag")}
                            queries={[buildQuery(p.sites, buildOpts(ed.date))]}
                            openKey={"alt:" + p.id}
                            engines={false}
                            muted
                            openedLog={openedLog}
                            onOpen={markOpened}
                          />
                        </>
                      ) : null}
                      {!combined ? (
                        <LinkRow
                          tag={t("google.diagnosticTag")}
                          query={buildDiagnosticQuery(p.sites, state.keywords)}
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
        </Panel>

        <Panel title={t("google.apiTitle")}>
          <div className="text-[13px] leading-relaxed text-(--muted)">
            {t("google.apiTextPrefix")} <b>{t("views.jobs")}</b>{" "}
            {t("google.apiTextSuffix")}
          </div>
        </Panel>
      </div>
    </SidebarLayout>
  );
}
