"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Eye, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { InboxRowSkeletons, LoadingStatus, TextSkeleton } from "@/components/ui/skeletons";
import { loadJSON, saveJSON, useLocalStorage } from "@/hooks/useLocalStorage";
import { FEED_ROLES, FEED_SENIORITY, FEED_SORTS } from "@/lib/direct/feed";
import { DEFAULT_INBOX_FILTER, INBOX_SEGMENTS, INBOX_SHOW, type InboxFilter, type InboxJob, type InboxSegment } from "@/lib/direct/inbox";
import type { DirectJob } from "@/lib/direct/types";
import type { StatusMap } from "@/lib/types";
import { DirectLogin } from "./DirectLogin";
import { InboxDetail } from "./InboxDetail";
import { salaryText } from "./labels";
import { directKeys, useDirectData, useScanPump } from "./useDirectData";
import { useDirectNotifier } from "./useDirectNotifier";
import { useInbox } from "./useInbox";

const KEY_FILTER = "jobSearchBuilder.inbox.filter.v1";
const KEY_VISIT = "jobSearchBuilder.inbox.visit.v1";
// Same key BoardTab and JobsTab use for the status map.
const KEY_STATUS = "jobSearchBuilder.status.v1";
const SNACK_MS = 6000;

const SEGMENT_LABEL = { matches: "Збіги", engineering: "Усі інженерні", startups: "Стартапи" } as const;
const SHOW_LABEL = { new: "Нові", all: "Усі", viewed: "Переглянуті" } as const;
const SORT_LABEL = { posted: "За датою публікації", found: "Нещодавно знайдені" } as const;
const ROLE_LABEL = { frontend: "Frontend", fullstack: "Fullstack", backend: "Backend", mobile: "Mobile", general: "Software" } as const;
const LEVEL_LABEL = { junior: "Junior", mid: "Middle", senior: "Senior", lead: "Lead" } as const;
const STACK_CHIPS = ["React", "TypeScript", "Node.js", "Next.js", "Python", "Golang", "Java", "PostgreSQL", "AWS", "React Native"];

const toggle = <T,>(list: T[], value: T) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);
const day = (iso: string) => new Date(iso).toLocaleDateString("uk-UA", { day: "2-digit", month: "2-digit", year: "2-digit" });

// Read once per page load, so switching sections does not clear the «Нова» badges.
let previousVisit: number | null | undefined;
function visitSince(): number | null {
  if (previousVisit === undefined) {
    previousVisit = loadJSON<number | null>(KEY_VISIT, null);
    saveJSON(KEY_VISIT, Date.now());
  }
  return previousVisit;
}

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <Button type="button" size="sm" variant={on ? "default" : "outline"} aria-pressed={on} onClick={onClick} className="h-7 rounded-full text-xs">
      {children}
    </Button>
  );
}

function Row({ job, selected, isNew, starred, onSelect }: { job: InboxJob; selected: boolean; isNew: boolean; starred: boolean; onSelect: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!selected) return;
    ref.current?.scrollIntoView?.({ block: "nearest" });
    // Focus follows the selection inside the list, so Enter acts on the selected row.
    if (document.activeElement?.hasAttribute("data-inbox-row")) ref.current?.focus({ preventScroll: true });
  }, [selected]);
  return (
    <button
      ref={ref}
      type="button"
      data-inbox-row
      aria-current={selected || undefined}
      onClick={onSelect}
      className={
        "card-surface job-row block w-full cursor-pointer scroll-my-2 px-3 py-2 text-left focus-visible:ring-2 focus-visible:ring-(--accent) focus-visible:outline-none " +
        (selected ? "shadow-[inset_3px_0_0_var(--accent)] [background:color-mix(in_srgb,var(--accent)_14%,var(--card))]" : "")
      }
    >
      <span className="flex items-baseline justify-between gap-3">
        <span className={"min-w-0 truncate text-sm font-semibold " + (job.viewed ? "text-(--muted)" : "")}>
          {isNew ? <span className="direct-job-new mr-1.5">Нова</span> : null}
          {starred ? <span role="img" aria-label="У Борді" className="mr-1 text-(--accent-text)">★</span> : null}
          {job.title}
        </span>
        <span
          className="shrink-0 text-xs text-(--muted)"
          title={`${job.postedAt ? `Опубліковано ${day(job.postedAt)} · ` : ""}Знайдено ${day(job.firstSeen)}`}
        >
          {day(job.postedAt ?? job.firstSeen)}
        </span>
      </span>
      <span className="mt-0.5 flex items-baseline justify-between gap-3 text-xs text-(--muted)">
        <span className="min-w-0 truncate">
          {job.viewed ? <span className="job-viewed mr-1.5"><Eye size={11} className="inline shrink-0" aria-hidden /> Переглянуто</span> : null}{job.company}{job.locations.length ? ` · ${job.locations.slice(0, 2).join(", ")}` : ""}</span>
        <span className="flex shrink-0 gap-2.5">
          {job.salary ? <span className="font-semibold text-(--ok-strong)">{salaryText(job.salary)}</span> : null}
          {job.score != null ? <span className="font-mono font-semibold text-(--fg)" title="Оцінка збігу"><span className="sr-only">Оцінка збігу </span>{job.score}/100</span> : null}
        </span>
      </span>
    </button>
  );
}

interface Props {
  segment: InboxSegment;
  onSegment: (segment: InboxSegment) => void;
  onOpenApplications: () => void;
}

export default function InboxTab(props: Props) {
  const direct = useDirectData();
  useDirectNotifier(direct.data);
  useScanPump((["main", "startups"] as const).filter((lane) => direct.data?.lanes[lane]?.status === "running"));
  if (direct.needsLogin) return <DirectLogin onLogin={direct.login} error={direct.error} />;
  return <InboxView direct={direct} {...props} />;
}

function InboxView({ direct, segment, onSegment, onOpenApplications }: Props & { direct: ReturnType<typeof useDirectData> }) {
  const { data, busy, action } = direct;
  const queryClient = useQueryClient();
  const [stored, setFilter] = useLocalStorage<InboxFilter>(KEY_FILTER, DEFAULT_INBOX_FILTER);
  // Filters saved before a field existed lack it; the segment comes from the URL.
  const filter = useMemo<InboxFilter>(() => ({ ...DEFAULT_INBOX_FILTER, ...stored, segment }), [stored, segment]);
  const [text, setText] = useState(filter.q);
  const [more, setMore] = useState(false);
  const [statusMap, setStatusMap] = useLocalStorage<StatusMap>(KEY_STATUS, {});
  const [since] = useState(visitSince);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [phoneOpen, setPhoneOpen] = useState(false);
  // Viewed marks made here, shown before the next refetch brings them from the server.
  const [marks, setMarks] = useState<Record<string, boolean>>({});
  // Opened from the «Нові» list: marked as viewed, but kept in place so the row does not jump away.
  const [opened, setOpened] = useState<ReadonlySet<string>>(() => new Set());
  const [letters, setLetters] = useState<Record<string, string>>({});
  const [snack, setSnack] = useState<InboxJob | null>(null);
  const [actionError, setActionError] = useState("");
  const sentinel = useRef<HTMLDivElement>(null);

  const query = useInbox(filter);
  const { hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = query;

  // A new server revision (a scan, another tab) refreshes the list without a reload.
  const revision = data?.revision;
  const seenRevision = useRef(revision);
  useEffect(() => {
    if (revision === undefined || revision === seenRevision.current) return;
    const first = seenRevision.current === undefined;
    seenRevision.current = revision;
    if (!first) void queryClient.invalidateQueries({ queryKey: directKeys.inbox });
  }, [revision, queryClient]);

  const loaded = useMemo(() => {
    const unique = new Map<string, InboxJob>();
    for (const job of query.data?.pages.flatMap((p) => p.jobs) ?? []) unique.set(job.id, job);
    return [...unique.values()];
  }, [query.data]);
  const jobs = useMemo(
    () =>
      loaded
        .map((job) => (job.id in marks ? { ...job, viewed: marks[job.id] } : job))
        .filter((job) => filter.show === "all" || (filter.show === "viewed" ? job.viewed : !job.viewed || opened.has(job.id))),
    [loaded, marks, opened, filter.show],
  );
  const counts = query.data?.pages[0]?.counts;
  // Rows hidden here are still in the server's count until the next refetch.
  const hiddenHere = loaded.length - jobs.length;
  // A refetch can drop the selected row (opened, so no longer new); its details stay until another row is picked.
  const [lastSelected, setLastSelected] = useState<InboxJob | null>(null);
  const listed = jobs.find((job) => job.id === selectedId);
  if (listed && listed !== lastSelected) setLastSelected(listed);
  const selected = listed ?? (selectedId && lastSelected?.id === selectedId ? lastSelected : (jobs[0] ?? null));

  // Load the next page when the end of the list scrolls into view; re-armed when rows are added or hidden.
  const rowCount = jobs.length;
  useEffect(() => {
    const el = sentinel.current;
    if (!el || isFetchNextPageError || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting && hasNextPage && !isFetchingNextPage) void fetchNextPage();
    }, { rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, [hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage, rowCount]);

  useEffect(() => {
    if (!snack) return;
    const id = setTimeout(() => setSnack(null), SNACK_MS);
    return () => clearTimeout(id);
  }, [snack]);

  const set = (patch: Partial<InboxFilter>) => {
    setFilter((f) => ({ ...DEFAULT_INBOX_FILTER, ...f, ...patch }));
    setSelectedId(null);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    set({ q: text });
  };

  const select = useCallback((job: InboxJob) => {
    setSelectedId(job.id);
    if (!window.matchMedia("(min-width: 1024px)").matches) setPhoneOpen(true);
  }, []);

  // Posts directly instead of `action`, which reloads the whole snapshot after every click.
  const saveViewed = async (job: InboxJob, viewed: boolean) => {
    setActionError("");
    setMarks((m) => ({ ...m, [job.id]: viewed }));
    try {
      const r = await fetch("/api/direct", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "viewed", jobId: job.id, viewed }),
      });
      if (!r.ok) throw new Error(((await r.json().catch(() => ({}))) as { error?: string }).error ?? `HTTP ${r.status}`);
      // Other cached segments and filters are out of date now; they refetch when opened.
      void queryClient.invalidateQueries({ queryKey: directKeys.inbox, refetchType: "none" });
    } catch (e) {
      setMarks((m) => ({ ...m, [job.id]: !viewed }));
      setSnack(null);
      setActionError(`Не вдалося зберегти позначку: ${e instanceof Error ? e.message : String(e)}`);
    }
  };
  const keepOpened = (id: string, keep: boolean) =>
    setOpened((ids) => {
      const next = new Set(ids);
      if (keep) next.add(id);
      else next.delete(id);
      return next;
    });
  // In «Нові» the mark hides the row; elsewhere it only changes the label (and leaves «Переглянуті» when removed).
  const mark = (job: InboxJob, viewed: boolean) => {
    const leaves = filter.show === "new" ? viewed : filter.show === "viewed" && !viewed;
    if (leaves && selected?.id === job.id) {
      const index = jobs.findIndex((j) => j.id === job.id);
      setSelectedId((jobs[index + 1] ?? jobs[index - 1])?.id ?? null);
      setPhoneOpen(false);
    }
    keepOpened(job.id, false);
    setSnack(filter.show === "new" && viewed ? job : null);
    void saveViewed(job, viewed);
  };
  // Opening the vacancy counts as viewing it.
  const markOpened = (job: InboxJob) => {
    if (job.viewed) return;
    setSelectedId(job.id);
    keepOpened(job.id, true);
    void saveViewed(job, true);
  };
  const undo = () => {
    if (!snack) return;
    setSelectedId(snack.id);
    mark(snack, false);
  };
  /** The value the hide/mark button sets. */
  const nextViewed = (job: InboxJob) => filter.show === "new" || !job.viewed;

  // Adds the job to the Board's starred column, or removes it from the Board.
  const toggleBoard = (job: InboxJob) => {
    const current = statusMap[job.url];
    if (
      current &&
      (current.status !== "star" || current.note) &&
      !window.confirm("Вакансія вже рухається по Борду або має нотатку. Прибрати її з Борду разом із нотатками?")
    ) {
      return;
    }
    setStatusMap((prev) => {
      if (!prev[job.url]) return { ...prev, [job.url]: { status: "star", ts: Date.now(), title: job.title, company: job.company, url: job.url } };
      const next = { ...prev };
      delete next[job.url];
      return next;
    });
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || !selected) return;
    const target = e.target instanceof HTMLElement ? e.target : null;
    if (target?.closest("input, textarea, select, [contenteditable], [role=dialog]") || document.querySelector("[role=dialog]")) return;
    // Physical keys, so j/k/s/h also work on the Ukrainian layout.
    const step = e.code === "ArrowDown" || e.code === "KeyJ" ? 1 : e.code === "ArrowUp" || e.code === "KeyK" ? -1 : 0;
    if (step) {
      e.preventDefault();
      const index = jobs.findIndex((job) => job.id === selected.id);
      const next = jobs[index + step];
      if (next) setSelectedId(next.id);
      else if (step > 0 && hasNextPage && !isFetchingNextPage) void fetchNextPage();
    } else if (e.code === "KeyS") toggleBoard(selected);
    else if (e.code === "KeyH") {
      if (!e.repeat) mark(selected, nextViewed(selected));
    }
    // Enter on a button or link keeps its own meaning, except on a list row.
    else if (e.code === "Enter" && !target?.closest("a, button:not([aria-current])")) {
      e.preventDefault();
      window.open(selected.url, "_blank", "noopener,noreferrer");
      markOpened(selected);
    }
  };
  const keyHandler = useRef(onKey);
  useEffect(() => {
    keyHandler.current = onKey;
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => keyHandler.current(e);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, []);

  const loadJob = useCallback(async (id: string) => {
    const r = await fetch(`/api/direct?action=job&id=${encodeURIComponent(id)}`, { cache: "no-store" });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return (await r.json()) as DirectJob;
  }, []);

  const detail = selected ? (
    <InboxDetail
      key={selected.id}
      job={selected}
      starred={!!statusMap[selected.url]}
      application={data?.applications.find((a) => a.jobId === selected.id)}
      busy={busy || !data}
      letter={letters[selected.id] ?? ""}
      loadJob={loadJob}
      onLetter={(value) => setLetters((all) => ({ ...all, [selected.id]: value }))}
      onStar={() => toggleBoard(selected)}
      hides={filter.show === "new"}
      onOpen={() => markOpened(selected)}
      onViewed={() => mark(selected, nextViewed(selected))}
      onPrepare={() => void action({ action: "prepare", jobId: selected.id })}
      onApplications={onOpenApplications}
    />
  ) : null;

  const error = actionError || direct.error || (query.error ? query.error.message : "");
  const extra = filter.roles.length + filter.seniority.length + filter.stack.length;

  return (
    <section aria-label="Вхідні">
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <div role="group" aria-label="Сегмент" className="flex flex-wrap gap-1.5">
          {INBOX_SEGMENTS.map((id) => (
            <Chip key={id} on={id === segment} onClick={() => { setSelectedId(null); onSegment(id); }}>
              {SEGMENT_LABEL[id]}
              {counts ? ` ${counts[id] - (id === segment ? hiddenHere : 0)}` : ""}
            </Chip>
          ))}
        </div>
        <form onSubmit={submit} className="flex min-w-56 flex-1 gap-2">
          <Input aria-label="Пошук у вхідних" placeholder="Назва, компанія, технологія" value={text} onChange={(e) => setText(e.target.value)} />
          <Button type="submit" variant="outline">Знайти</Button>
        </form>
      </div>
      <div className="mb-3 flex flex-wrap gap-1.5">
        <Chip on={filter.openToUa} onClick={() => set({ openToUa: !filter.openToUa })}>Україна / Європа</Chip>
        <Chip on={filter.aiNative} onClick={() => set({ aiNative: !filter.aiNative })}>AI-native</Chip>
        <Chip on={filter.remoteOnly} onClick={() => set({ remoteOnly: !filter.remoteOnly })}>Лише remote</Chip>
        <Chip on={filter.salary} onClick={() => set({ salary: !filter.salary })}>Із зарплатою</Chip>
        <Chip on={filter.hideFlagged} onClick={() => set({ hideFlagged: !filter.hideFlagged })}>Без прапорців</Chip>
        {segment !== "engineering" ? <Chip on={filter.includeReview} onClick={() => set({ includeReview: !filter.includeReview })}>+ на перевірку</Chip> : null}
        {segment === "startups" ? <Chip on={filter.includeOther} onClick={() => set({ includeOther: !filter.includeOther })}>+ інші інженерні</Chip> : null}
        <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" aria-expanded={more} aria-controls="inbox-more" onClick={() => setMore((v) => !v)}>
          <SlidersHorizontal size={13} /> Ще фільтри{extra ? ` (${extra})` : ""}
        </Button>
        <div role="group" aria-label="Показувати" className="flex flex-wrap gap-1.5 lg:ml-auto">
          {INBOX_SHOW.map((show) => <Chip key={show} on={filter.show === show} onClick={() => set({ show })}>{SHOW_LABEL[show]}</Chip>)}
        </div>
        <div role="group" aria-label="Сортування" className="flex flex-wrap gap-1.5">
          {FEED_SORTS.map((sort) => <Chip key={sort} on={filter.sort === sort} onClick={() => set({ sort })}>{SORT_LABEL[sort]}</Chip>)}
        </div>
      </div>
      <div id="inbox-more" hidden={!more} className="mb-3 space-y-2">
        <div role="group" aria-label="Роль" className="flex flex-wrap gap-1.5">
          {FEED_ROLES.map((role) => <Chip key={role} on={filter.roles.includes(role)} onClick={() => set({ roles: toggle(filter.roles, role) })}>{ROLE_LABEL[role]}</Chip>)}
        </div>
        <div role="group" aria-label="Рівень" className="flex flex-wrap gap-1.5">
          {FEED_SENIORITY.map((level) => <Chip key={level} on={filter.seniority.includes(level)} onClick={() => set({ seniority: toggle(filter.seniority, level) })}>{LEVEL_LABEL[level]}</Chip>)}
        </div>
        <div role="group" aria-label="Стек" className="flex flex-wrap gap-1.5">
          {STACK_CHIPS.map((tech) => <Chip key={tech} on={filter.stack.includes(tech)} onClick={() => set({ stack: toggle(filter.stack, tech) })}>{tech}</Chip>)}
        </div>
      </div>

      {error ? (
        <div role="alert" className="mb-3 flex items-center gap-3 text-sm text-red-500">
          {error}
          {query.error ? <Button size="sm" variant="outline" onClick={() => void (isFetchNextPageError ? fetchNextPage() : query.refetch())}>Спробувати ще</Button> : null}
        </div>
      ) : null}

      <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-4 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div>
          {query.isPending ? <><LoadingStatus /><InboxRowSkeletons count={10} /></> : null}
          {!query.isPending && !query.error && jobs.length === 0 && !hasNextPage ? (
            <p className="text-sm text-(--muted)">Тут порожньо. Спробуй інший сегмент, «Усі» замість «Нові» або менше фільтрів.</p>
          ) : null}
          <ul className="space-y-1.5" aria-label="Вакансії">
            {jobs.map((job) => (
              <li key={job.id}>
                <Row
                  job={job}
                  selected={job.id === selected?.id}
                  isNew={!job.viewed && since !== null && Date.parse(job.firstSeen) > since}
                  starred={!!statusMap[job.url]}
                  onSelect={() => select(job)}
                />
              </li>
            ))}
          </ul>
          {isFetchingNextPage ? <div className="mt-2"><InboxRowSkeletons count={2} /></div> : null}
          {hasNextPage ? (
            <Button className="mt-3" variant="outline" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>
              {isFetchingNextPage ? "Завантажуємо…" : "Показати ще"}
            </Button>
          ) : null}
          <div ref={sentinel} aria-hidden />
        </div>
        {query.isPending ? (
          <div className="panel hidden p-4 lg:block"><TextSkeleton lines={8} /></div>
        ) : null}
        {detail && !phoneOpen ? (
          <div className="panel sticky top-4 hidden max-h-[calc(100vh-2rem)] overflow-y-auto p-4 lg:block" tabIndex={0} role="region" aria-label="Деталі вакансії">
            {detail}
          </div>
        ) : null}
      </div>

      <Dialog open={phoneOpen && !!detail} onOpenChange={setPhoneOpen}>
        <DialogContent
          showClose={false}
          aria-describedby={undefined}
          className="top-0 left-0 h-dvh max-h-none max-w-none translate-x-0 translate-y-0 rounded-none border-0 sm:max-h-none"
        >
          <DialogTitle className="sr-only">Деталі вакансії</DialogTitle>
          <DialogClose asChild><Button size="sm" variant="outline" className="mb-3"><ArrowLeft size={14} /> Назад</Button></DialogClose>
          {detail}
        </DialogContent>
      </Dialog>

      <div role="status" className="pointer-events-none fixed inset-x-0 bottom-4 z-40 flex justify-center px-4">
        {snack ? (
          <div className="pointer-events-auto flex max-w-full items-center gap-3 rounded-[10px] border border-(--border) bg-(--card) px-3 py-2 text-sm shadow-lg">
            <span className="min-w-0 truncate">Сховано: {snack.title}</span>
            <Button size="sm" variant="outline" onClick={undo}>Повернути</Button>
          </div>
        ) : null}
      </div>
    </section>
  );
}
