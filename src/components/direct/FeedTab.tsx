"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Rss, Search } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Panel, PanelFooter } from "@/components/layout/Panel";
import { SidebarLayout, SIDEBAR_BODY_CLASS } from "@/components/layout/SidebarLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CardSkeletons, TextSkeleton } from "@/components/ui/skeletons";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { DEFAULT_FEED_FILTER, FEED_ROLES, FEED_SENIORITY, FEED_SORTS, type FeedFilter, type FeedJob } from "@/lib/direct/feed";
import type { StatusMap } from "@/lib/types";
import { DirectLogin } from "./DirectLogin";
import { FeedJobCard } from "./FeedJobCard";
import { useFeed } from "./useFeed";
import { directKeys } from "./useDirectData";

const KEY_FILTER = "jobSearchBuilder.feed.filter.v1";
// Same key BoardTab and JobsTab use for the status map.
const KEY_STATUS = "jobSearchBuilder.status.v1";
const ROLE_LABEL = { frontend: "Frontend", fullstack: "Fullstack", backend: "Backend", mobile: "Mobile", general: "Software" } as const;
const LEVEL_LABEL = { junior: "Junior", mid: "Middle", senior: "Senior", lead: "Lead" } as const;
const SORT_LABEL = { posted: "За датою публікації", found: "Нещодавно знайдені" } as const;
const STACK_CHIPS = ["React", "TypeScript", "Node.js", "Next.js", "Python", "Golang", "Java", "PostgreSQL", "AWS", "React Native"];

const toggle = <T,>(list: T[], value: T) => (list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: string }) {
  return (
    <Button type="button" size="sm" variant={on ? "default" : "outline"} aria-pressed={on} onClick={onClick} className="h-7 rounded-full text-xs">
      {children}
    </Button>
  );
}

function JobDetails({ job, onClose }: { job: FeedJob; onClose: () => void }) {
  const details = useQuery({
    queryKey: directKeys.job(job.id),
    queryFn: async () => {
      const r = await fetch(`/api/direct?action=job&id=${encodeURIComponent(job.id)}`, { cache: "no-store" });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return (await r.json()) as { description?: string };
    },
    staleTime: Infinity,
  });
  return (
    <Dialog open onOpenChange={(open) => (open ? null : onClose())}>
      <DialogContent className="max-h-[85vh] overflow-y-auto">
        <DialogHeader><DialogTitle>{job.title} · {job.company}</DialogTitle></DialogHeader>
        {details.isPending ? (
          <div role="status"><span className="sr-only">Завантаження…</span><TextSkeleton lines={6} /></div>
        ) : (
          <p className="whitespace-pre-line text-sm leading-6">
            {details.error ? "Не вдалося завантажити опис." : details.data?.description || "Опису немає."}
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}

export default function FeedTab() {
  const [stored, setFilter] = useLocalStorage<FeedFilter>(KEY_FILTER, DEFAULT_FEED_FILTER);
  // Filters saved before a field existed lack it.
  const filter = { ...DEFAULT_FEED_FILTER, ...stored };
  const [text, setText] = useState(filter.q);
  const [details, setDetails] = useState<FeedJob | null>(null);
  const [statusMap, setStatusMap] = useLocalStorage<StatusMap>(KEY_STATUS, {});
  const { query, needsLogin, login, loginError, error } = useFeed(filter);
  const sentinel = useRef<HTMLDivElement>(null);
  const { hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage } = query;

  // Load the next page when the end of the list scrolls into view.
  useEffect(() => {
    const el = sentinel.current;
    if (!el || isFetchNextPageError || typeof IntersectionObserver === "undefined") return;
    const io = new IntersectionObserver((entries) => {
      if (entries[0]?.isIntersecting && hasNextPage && !isFetchingNextPage) void fetchNextPage();
    }, { rootMargin: "400px" });
    io.observe(el);
    return () => io.disconnect();
  }, [hasNextPage, isFetchingNextPage, isFetchNextPageError, fetchNextPage]);

  if (needsLogin) return <DirectLogin onLogin={login} error={loginError} />;

  const set = (patch: Partial<FeedFilter>) => setFilter((f) => ({ ...f, ...patch }));
  const submit = (e: FormEvent) => {
    e.preventDefault();
    set({ q: text });
  };
  const jobs = query.data?.pages.flatMap((p) => p.jobs) ?? [];
  const total = query.data?.pages[0]?.total ?? 0;
  // Adds the job to the Board's starred column, or removes it from the Board.
  const toggleBoard = (job: FeedJob) => {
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

  return (
    <SidebarLayout
      sidebar={
        <Panel title="Фільтри стрічки" icon={<Search size={16} />} bodyClassName={SIDEBAR_BODY_CLASS}>
          <form onSubmit={submit} className="mb-3.5 flex gap-2">
            <Input aria-label="Пошук у стрічці" placeholder="Назва або компанія" value={text} onChange={(e) => setText(e.target.value)} />
            <Button type="submit" variant="outline">Знайти</Button>
          </form>
          <h3 className="mb-1.5 text-[12px] font-semibold text-(--muted)">Сортування</h3>
          <div className="mb-3.5 flex flex-wrap gap-1.5">
            {FEED_SORTS.map((sort) => <Chip key={sort} on={filter.sort === sort} onClick={() => set({ sort })}>{SORT_LABEL[sort]}</Chip>)}
          </div>
          <h3 className="mb-1.5 text-[12px] font-semibold text-(--muted)">Роль</h3>
          <div className="mb-3.5 flex flex-wrap gap-1.5">
            {FEED_ROLES.map((role) => <Chip key={role} on={filter.roles.includes(role)} onClick={() => set({ roles: toggle(filter.roles, role) })}>{ROLE_LABEL[role]}</Chip>)}
          </div>
          <h3 className="mb-1.5 text-[12px] font-semibold text-(--muted)">Рівень</h3>
          <div className="mb-3.5 flex flex-wrap gap-1.5">
            {FEED_SENIORITY.map((level) => <Chip key={level} on={filter.seniority.includes(level)} onClick={() => set({ seniority: toggle(filter.seniority, level) })}>{LEVEL_LABEL[level]}</Chip>)}
          </div>
          <h3 className="mb-1.5 text-[12px] font-semibold text-(--muted)">Стек</h3>
          <div className="mb-3.5 flex flex-wrap gap-1.5">
            {STACK_CHIPS.map((tech) => <Chip key={tech} on={filter.stack.includes(tech)} onClick={() => set({ stack: toggle(filter.stack, tech) })}>{tech}</Chip>)}
          </div>
          <label className="mb-2 flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" checked={filter.openToUa} onChange={(e) => set({ openToUa: e.target.checked })} /> Доступно з України/Європи
          </label>
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" checked={filter.salary} onChange={(e) => set({ salary: e.target.checked })} /> Лише з зарплатою
          </label>
        </Panel>
      }
    >
      <Panel
        title="Стрічка"
        icon={<Rss size={16} />}
        count={total}
        footer={hasNextPage ? <PanelFooter end={<Button disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>{isFetchingNextPage ? "Завантажуємо…" : "Показати ще"}</Button>} /> : undefined}
      >
        <p className="mb-3 text-sm text-(--muted)" role="status">
          {query.isPending ? <span className="sr-only">Завантаження…</span> : `знайдено ${total}`}
        </p>
        {error ? (
          <div role="alert" className="mb-3 flex items-center gap-3 text-sm text-red-500">
            {error} <Button size="sm" variant="outline" onClick={() => void query.refetch()}>Спробувати ще</Button>
          </div>
        ) : null}
        {!query.isPending && !error && jobs.length === 0 ? (
          <p className="text-sm text-(--muted)">Нічого не знайдено. Спробуй прибрати рівень чи стек або вимкнути «Лише з зарплатою».</p>
        ) : null}
        <div className="flex flex-col gap-3">
          {jobs.map((job) => (
            <FeedJobCard key={job.id} job={job} starred={!!statusMap[job.url]} onDetails={() => setDetails(job)} onStar={() => toggleBoard(job)} />
          ))}
        </div>
        {query.isPending && !error ? <CardSkeletons count={5} /> : null}
        {isFetchingNextPage ? <div className="mt-3"><CardSkeletons count={2} /></div> : null}
        <div ref={sentinel} aria-hidden />
      </Panel>
      {details ? <JobDetails job={details} onClose={() => setDetails(null)} /> : null}
    </SidebarLayout>
  );
}
