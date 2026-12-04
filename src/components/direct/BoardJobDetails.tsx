"use client";

import { useQuery } from "@tanstack/react-query";
import { TextSkeleton } from "@/components/ui/skeletons";
import type { DirectJob } from "@/lib/direct/types";
import { JobChips, JobFlags, MatchWhy } from "./JobFacts";
import { directKeys } from "./useDirectData";

const day = (value: string | null | undefined) => {
  const t = value ? Date.parse(value) : NaN;
  return Number.isNaN(t) ? null : new Date(t).toLocaleDateString("uk-UA");
};

/**
 * The vacancy behind a Board card, as the Inbox knows it: where, when, salary, stack, why it
 * matched, red flags and the description. Cards added from the Inbox keep the job id; older
 * cards are looked up by their URL. Cards from elsewhere have nothing here.
 */
export function BoardJobDetails({ jobId, url }: { jobId?: string; url: string }) {
  const query = useQuery({
    queryKey: jobId ? directKeys.job(jobId) : [...directKeys.all, "job-url", url],
    queryFn: async (): Promise<DirectJob | null> => {
      const param = jobId ? `id=${encodeURIComponent(jobId)}` : `url=${encodeURIComponent(url)}`;
      const r = await fetch(`/api/direct?action=job&${param}`, { cache: "no-store" });
      if (r.status === 404) return null;
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return (await r.json()) as DirectJob;
    },
    staleTime: 5 * 60_000,
    retry: false,
  });

  if (query.isPending) {
    return <div role="status" className="mb-4"><span className="sr-only">Завантаження…</span><TextSkeleton lines={5} /></div>;
  }
  if (query.isError) {
    return <p className="mb-4 text-sm text-(--muted)">Не вдалося завантажити деталі вакансії.</p>;
  }
  const job = query.data;
  if (!job) return <p className="mb-4 text-sm text-(--muted)">Деталей цієї вакансії немає у «Вхідних».</p>;

  const posted = day(job.published);
  return (
    <section aria-label="Про вакансію" className="mb-4">
      <p className="text-sm text-(--muted)">{job.locations.length ? job.locations.join(", ") : "Локацію не вказано"}</p>
      <p className="mt-1 text-xs text-(--muted)">
        {posted ? `Опубліковано ${posted} · ` : ""}Знайдено {day(job.firstSeen)}{job.closed ? " · вакансію закрито" : ""}
      </p>
      <div className="mt-2">
        <JobChips remote={job.remote} role={job.role} seniority={job.seniority} openToUa={job.openToUa} salary={job.salary} stack={job.stack} />
      </div>
      <JobFlags flags={job.flags ?? []} />
      <MatchWhy match={job.match} />
      <h3 className="mt-4 mb-1 text-[13px] font-semibold">Опис</h3>
      <div className="max-h-72 overflow-y-auto rounded-[10px] border border-(--border) p-3" tabIndex={0} aria-label="Повний текст вакансії">
        <p className="text-sm leading-6 break-words whitespace-pre-line">{job.description || "Повного опису немає, перевір за посиланням."}</p>
      </div>
    </section>
  );
}
