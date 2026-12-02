"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Check, Copy, ExternalLink, Eye, EyeOff, FileText, Mail, Star, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { TextSkeleton } from "@/components/ui/skeletons";
import { getUserId } from "@/hooks/useUserId";
import { FLAG_LABELS } from "@/lib/direct/flags";
import type { InboxJob } from "@/lib/direct/inbox";
import type { Application, DirectJob } from "@/lib/direct/types";
import { applicationStatusLabels, salaryText } from "./labels";
import { MatchScore } from "./MatchScore";
import { directKeys } from "./useDirectData";

const KEY_PROFILE = "jobSearchBuilder.profile";
const ROLE_LABEL = { frontend: "Frontend", fullstack: "Fullstack", backend: "Backend", mobile: "Mobile", general: "Software" } as const;
const LEVEL_LABEL = { junior: "Junior", mid: "Middle", senior: "Senior", lead: "Lead" } as const;
const REMOTE_LABEL = { remote: "Remote", hybrid: "Гібрид", office: "Офіс", unknown: "Формат не вказано" } as const;
const CHIP = "rounded-full bg-(--chip) px-2 py-0.5";

export type LetterLang = "en" | "uk";
const day = (iso: string) => new Date(iso).toLocaleDateString("uk-UA");

function readProfile(): string {
  try {
    return window.localStorage.getItem(KEY_PROFILE) ?? "";
  } catch {
    return "";
  }
}

export function InboxDetail({
  job, starred, application, busy, letter, hides, loadJob, onLetter, onOpen, onStar, onViewed, onPrepare, onApplications,
}: {
  job: InboxJob;
  starred: boolean;
  application: Application | undefined;
  busy: boolean;
  /** Letter already written for this job; kept by the parent so switching rows does not lose it. */
  letter: string;
  loadJob: (id: string) => Promise<DirectJob>;
  onLetter: (text: string) => void;
  /** True in the «Нові» list, where marking a row as viewed hides it. */
  hides: boolean;
  /** The vacancy page was opened. */
  onOpen: () => void;
  onStar: () => void;
  onViewed: () => void;
  onPrepare: () => void;
  onApplications: () => void;
}) {
  const details = useQuery({ queryKey: directKeys.job(job.id), queryFn: () => loadJob(job.id), staleTime: Infinity });
  const [letterLang, setLetterLang] = useState<LetterLang>("en");
  const [writing, setWriting] = useState(false);
  const [letterError, setLetterError] = useState("");
  const [copied, setCopied] = useState(false);

  const writeLetter = async () => {
    setWriting(true);
    setLetterError("");
    setCopied(false);
    try {
      const r = await fetch("/api/cover-letter", {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-user-id": getUserId() },
        body: JSON.stringify({
          title: job.title, company: job.company, description: details.data?.description ?? "", url: job.url,
          lang: letterLang, profile: readProfile(),
        }),
      });
      const body = (await r.json().catch(() => ({}))) as { letter?: string; error?: string };
      if (!r.ok) throw new Error(body.error ?? `HTTP ${r.status}`);
      if (!body.letter) throw new Error("Лист не згенеровано, спробуй ще раз");
      onLetter(body.letter);
    } catch (e) {
      setLetterError(e instanceof Error ? e.message : String(e));
    } finally {
      setWriting(false);
    }
  };
  const copyLetter = async () => {
    try {
      await navigator.clipboard.writeText(letter);
      setCopied(true);
    } catch {
      setLetterError("Не вдалося скопіювати: браузер не дав доступу до буфера");
    }
  };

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
      <div className="mt-3 flex flex-wrap gap-1.5 text-xs">
        {job.viewed ? <span className="job-viewed"><Eye size={11} className="inline shrink-0" aria-hidden /> Переглянуто</span> : null}
        <span className={CHIP}>{REMOTE_LABEL[job.remote]}</span>
        {job.role ? <span className={`${CHIP} font-semibold`}>{ROLE_LABEL[job.role]}</span> : null}
        {job.seniority ? <span className={CHIP}>{LEVEL_LABEL[job.seniority]}</span> : null}
        {job.openToUa === true ? <span className={CHIP}>🇺🇦/🇪🇺 доступно</span> : null}
        {job.openToUa === null ? <span className={CHIP}>регіон невідомий</span> : null}
        {job.salary ? <span className={`${CHIP} font-semibold text-(--ok-strong)`}>{salaryText(job.salary)}</span> : null}
        {job.stack.map((tech) => <span key={tech} className="rounded-full border border-(--border) px-2 py-0.5">{tech}</span>)}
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
        <Button size="sm" variant="outline" disabled={writing || details.isPending} onClick={() => void writeLetter()}>
          <Mail size={13} /> {writing ? "Пишемо…" : letter ? "Новий лист" : "Лист"}
        </Button>
        <div role="group" aria-label="Мова листа" className="inline-flex overflow-hidden rounded-md border border-(--border)">
          {(["en", "uk"] as const).map((lang) => (
            <Button key={lang} type="button" size="sm" variant={letterLang === lang ? "secondary" : "ghost"} aria-pressed={letterLang === lang} className="rounded-none px-2 text-xs" onClick={() => setLetterLang(lang)}>
              {lang === "en" ? "EN" : "UA"}
            </Button>
          ))}
        </div>
        {application ? (
          <Button size="sm" variant="outline" onClick={onApplications}>{applicationStatusLabels[application.status]}</Button>
        ) : job.matchKind === "match" ? (
          <Button size="sm" variant="outline" disabled={busy} onClick={onPrepare}><FileText size={13} /> Підготувати заявку</Button>
        ) : null}
        <Button size="sm" variant="outline" onClick={onViewed}>
          {hides ? <><EyeOff size={13} /> Сховати</> : job.viewed ? <><Undo2 size={13} /> Зняти позначку</> : <><Eye size={13} /> Переглянуто</>}
        </Button>
      </div>

      {letterError ? <p role="alert" className="mt-3 text-sm text-red-500">{letterError}</p> : null}
      {letter ? (
        <section className="mt-4 rounded-[10px] border border-(--border) p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <h3 className="text-[13px] font-semibold">Супровідний лист</h3>
            <Button size="sm" variant="outline" onClick={() => void copyLetter()}>
              {copied ? <><Check size={13} /> Скопійовано</> : <><Copy size={13} /> Копіювати</>}
            </Button>
          </div>
          <p className="text-sm leading-6 whitespace-pre-line">{letter}</p>
        </section>
      ) : null}

      {job.flags.length ? (
        <ul className="mt-4 space-y-1.5">
          {job.flags.map((f) => (
            <li key={f.kind} className="text-sm"><span className="direct-job-flag">{FLAG_LABELS[f.kind]}</span> <span className="text-(--muted)">{f.evidence}</span></li>
          ))}
        </ul>
      ) : null}

      {job.matchKind !== "skip" && match ? (
        <section className="mt-4">
          <h3 className="text-[13px] font-semibold">Чому збіг · <MatchScore score={match.score} /></h3>
          <p className="mt-1 text-sm">{match.reason}</p>
          {match.evidence.map((e, i) => <blockquote key={i} className="mt-2 border-l-2 border-(--accent) pl-3 text-sm text-(--muted)">{e}</blockquote>)}
        </section>
      ) : null}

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
