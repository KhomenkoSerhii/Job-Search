"use client";

import { ExternalLink, FileText, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { FeedJob } from "@/lib/direct/feed";

const ROLE_LABEL: Record<FeedJob["role"], string> = { frontend: "Frontend", fullstack: "Fullstack", backend: "Backend", mobile: "Mobile", general: "Software" };
const LEVEL_LABEL = { junior: "Junior", mid: "Middle", senior: "Senior", lead: "Lead" } as const;
const PERIOD = { year: "рік", month: "міс", hour: "год" } as const;

const day = (iso: string) => new Date(iso).toLocaleDateString("uk-UA");

export function salaryText(s: NonNullable<FeedJob["salary"]>): string {
  const n = (v: number) => (v >= 1000 ? `${Math.round(v / 1000)}k` : String(v));
  return `${s.currency} ${n(s.min ?? 0)}${s.max ? `–${n(s.max)}` : "+"} / ${PERIOD[s.period]}`;
}

export function FeedJobCard({ job, starred, onDetails, onStar }: { job: FeedJob; starred: boolean; onDetails: () => void; onStar: () => void }) {
  return (
    <article className="card-surface rounded-[12px] p-3.5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-[15px] font-semibold">{job.title}</h3>
        {/* The publish date; jobs without one fall back to the date the scanner found them, and say so. */}
        <span className="text-xs text-(--muted)" title={job.postedAt ? `Знайдено ${day(job.firstSeen)}` : undefined}>
          {job.postedAt ? `Опубліковано ${day(job.postedAt)}` : `Знайдено ${day(job.firstSeen)}`}
        </span>
      </div>
      <p className="text-sm text-(--muted)">{job.company}{job.locations.length ? ` · ${job.locations.slice(0, 2).join(", ")}` : ""}</p>
      <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
        <span className="rounded-full bg-(--chip) px-2 py-0.5 font-semibold">{ROLE_LABEL[job.role]}</span>
        {job.seniority ? <span className="rounded-full bg-(--chip) px-2 py-0.5">{LEVEL_LABEL[job.seniority]}</span> : null}
        {job.openToUa === true ? <span className="rounded-full bg-(--chip) px-2 py-0.5">🇺🇦/🇪🇺 доступно</span> : null}
        {job.openToUa === null ? <span className="rounded-full bg-(--chip) px-2 py-0.5 text-(--muted)">регіон невідомий</span> : null}
        {job.salary ? <span className="rounded-full bg-(--chip) px-2 py-0.5 font-semibold text-(--ok-strong)">{salaryText(job.salary)}</span> : null}
        {job.stack.slice(0, 5).map((tech) => (
          <span key={tech} className="rounded-full border border-(--border) px-2 py-0.5">{tech}</span>
        ))}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button asChild size="sm">
          <a href={job.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={13} /> Відкрити</a>
        </Button>
        <Button size="sm" variant="outline" onClick={onDetails}><FileText size={13} /> Деталі</Button>
        <Button
          size="sm"
          variant="outline"
          onClick={onStar}
          aria-pressed={starred}
          title={starred ? "Прибрати з Борду" : "Додати в «Обрані» на Борді"}
          className={starred ? "border-amber-400 bg-amber-400 text-black hover:bg-amber-300 hover:text-black" : undefined}
        >
          <Star size={13} fill={starred ? "currentColor" : "none"} /> {starred ? "У Борді" : "У Борд"}
        </Button>
      </div>
    </article>
  );
}
