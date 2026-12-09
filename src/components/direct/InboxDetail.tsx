"use client";

import { useQuery } from "@tanstack/react-query";
import { ExternalLink, Eye, EyeOff, Star, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TextSkeleton } from "@/components/ui/skeletons";
import type { InboxJob } from "@/lib/direct/inbox";
import type { DirectJob } from "@/lib/direct/types";
import { JobChips, JobFlags, MatchWhy } from "./JobFacts";
import { directKeys } from "./useDirectData";


const day = (iso: string) => new Date(iso).toLocaleDateString("uk-UA");

export function InboxDetail({
  job, starred, hides, isDemo = false, loadJob, onOpen, onStar, onViewed,
}: {
  job: InboxJob;
  starred: boolean;
  isDemo?: boolean;
  loadJob: (id: string) => Promise<DirectJob>;
  /** True in the «Нові» list, where marking a row as viewed hides it. */
  hides: boolean;
  /** The vacancy page was opened. */
  onOpen: () => void;
  onStar: () => void;
  onViewed: () => void;
}) {
  const details = useQuery({ queryKey: directKeys.job(job.id), queryFn: () => loadJob(job.id), staleTime: Infinity });
  const match = details.data?.match;
  return (
    <article aria-label={job.title}>
      <h2 className="text-lg leading-snug font-semibold">{job.title}</h2>
      <p className="mt-1 text-sm text-(--muted)">
        {job.company}{job.locations.length ? ` · ${job.locations.join(", ")}` : ""}
      </p>
      <p className="mt-1 text-xs text-(--muted)">
        {job.postedAt ? `Опубліковано ${day(job.postedAt)} · ` : ""}Знайдено {day(job.firstSeen)}
      </p>
      <div className="mt-3">
        <JobChips remote={job.remote} role={job.role} seniority={job.seniority} openToUa={job.openToUa} salary={job.salary} stack={job.stack}>
          {job.viewed ? <span className="job-viewed"><Eye size={11} className="inline shrink-0" aria-hidden /> Переглянуто</span> : null}
        </JobChips>
      </div>

      <div className="mt-4 flex flex-wrap gap-2">
        <Button asChild size="sm">
          <a href={job.url} target="_blank" rel="noopener noreferrer" onClick={onOpen} onAuxClick={(e) => { if (e.button === 1) onOpen(); }}>
            <ExternalLink size={13} /> Відкрити
          </a>
        </Button>
        <Button
          size="sm" variant="outline" onClick={onStar} aria-pressed={starred}
          title={starred ? "Прибрати з Борду" : "Додати в «Обрані» на Борді"}
          className={starred ? "border-amber-400 bg-amber-400 text-black hover:bg-amber-300 hover:text-black" : undefined}
        >
          <Star size={13} fill={starred ? "currentColor" : "none"} /> {starred ? "У Борді" : "У Борд"}
        </Button>
        <Button size="sm" variant="outline" onClick={onViewed} disabled={isDemo} title={isDemo ? "Недоступно в гостьовому режимі" : undefined}>
          {hides ? <><EyeOff size={13} /> Сховати</> : job.viewed ? <><Undo2 size={13} /> Зняти позначку</> : <><Eye size={13} /> Переглянуто</>}
        </Button>
      </div>

      <JobFlags flags={job.flags} />
      {job.matchKind !== "skip" && match ? <MatchWhy match={match} /> : null}

      <section className="mt-4">
        <h3 className="mb-1 text-[13px] font-semibold">Опис</h3>
        {details.isPending ? (
          <div role="status"><span className="sr-only">Завантаження…</span><TextSkeleton lines={6} /></div>
        ) : details.isError ? (
          <p className="text-sm">Не вдалося завантажити опис. <Button size="sm" variant="outline" onClick={() => void details.refetch()}>Спробувати ще</Button></p>
        ) : (
          <p className="text-sm leading-6 break-words whitespace-pre-line">{details.data.description || "Повного опису немає, перевір за посиланням."}</p>
        )}
      </section>
    </article>
  );
}
