"use client";

import { memo, useCallback, useEffect, useState } from 'react';
import { ArrowUpRight, MapPin, FileText, Send, Radio } from 'lucide-react';
import { TiltCard } from '@/components/layout/TiltCard';
import { Stagger } from '@/components/layout/Stagger';
import { Button } from '@/components/ui/button';
import type { DirectJob, SnapshotJob, Application } from '@/lib/direct/types';
import { flagsOf, FLAG_LABELS } from '@/lib/direct/flags';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';

interface Props {
  jobs: SnapshotJob[];
  applications: Application[];
  busy: boolean;
  statusLabels: Record<Application['status'], string>;
  onAction: (action: Record<string, unknown>) => Promise<unknown>;
  loadJob: (id: string) => Promise<DirectJob>;
  onApplications: () => void;
}
const date = (value: string) => new Date(value).toLocaleString('uk-UA');

function JobActions({job, applications, busy, statusLabels, onAction, onApplications}: Omit<Props, "loadJob"> & {job: SnapshotJob}) {
    const app = applications.find(a => a.jobId === job.id);
    return app ? <Button size="sm" variant="outline" onClick={onApplications}>{statusLabels[app.status]}</Button> : <>
      <Button size="sm" variant="outline" disabled={busy} onClick={() => onAction({ action: 'prepare', jobId: job.id })}><FileText size={14} />Підготувати</Button>
      <Button size="sm" disabled={busy || job.match.kind !== 'match'} onClick={() => onAction({ action: 'apply', jobId: job.id })}><Send size={14} />Подати заявку</Button>
    </>;
  }

const JobGrid = memo(function JobGrid({ jobs, applications, busy, statusLabels, onAction, onApplications, onOpen }: Omit<Props, 'loadJob'> & { onOpen: (job: SnapshotJob) => void }) {
  const [limit, setLimit] = useState(100);
  return <>
    {jobs.length === 0 ? <div className="card-surface py-12 text-center"><Radio className="mx-auto mb-3 text-(--accent-2)" /><h3 className="font-semibold">Тут з’являться відповідні вакансії</h3><p className="mt-2 text-sm text-(--muted)">Запусти перевірку джерел або зміни фільтри.</p></div> : null}
    <Stagger className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
      {jobs.slice(0, limit).map(job => <TiltCard key={job.id} role="article" className="direct-job-card" data-viewed={!!job.viewed} data-new={!!job.isNew}>
        <div className="direct-job-card-content">
          <div className="flex items-center justify-between gap-3 text-sm text-(--muted)"><span className="truncate">{job.company}</span><div className="flex shrink-0 items-center gap-2">{flagsOf(job).map(f => <span key={f.kind} className="direct-job-flag" title={f.evidence}>{FLAG_LABELS[f.kind]}</span>)}{job.isNew ? <span className="direct-job-new">Нова</span> : null}<label className="flex cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-1 text-xs hover:bg-(--card)/60" title={job.viewed?'Зняти позначку перегляду':'Позначити як переглянуту'}><input type="checkbox" className="h-4 w-4 cursor-pointer accent-emerald-600" aria-label={`Переглянуто: ${job.title}`} checked={!!job.viewed} disabled={busy} onChange={e=>onAction({action:'viewed',jobId:job.id,viewed:e.target.checked})}/><span>{job.viewed?'Переглянуто':'Глянув'}</span></label></div></div>
          <button className="mt-2 cursor-pointer text-left text-xl font-semibold leading-snug tracking-tight outline-none hover:underline focus-visible:underline" onClick={() => onOpen(job)}>{job.title}</button>
          <div className="mt-5 flex flex-wrap gap-1.5">{job.match.technologies.slice(0, 5).map(t => <span className="direct-job-tech" key={t}>{t}</span>)}{job.match.technologies.length > 5 ? <span className="direct-job-tech">+{job.match.technologies.length - 5}</span> : null}</div>
          <div className="mt-auto pt-8">
            <div className="flex items-end justify-between gap-3"><div className="min-w-0 space-y-2"><p className="text-sm"><span className="font-mono font-semibold">{job.match.score}/100</span><span className="ml-2 text-(--muted)">{job.match.kind === 'review' ? 'Потрібна перевірка' : 'Збіг за стеком'}</span></p><p className="flex min-w-0 items-center gap-1.5 text-sm text-(--muted)" title={job.locations.join(' · ')}><MapPin size={14} className="shrink-0" /><span className="truncate">{job.locations.join(' · ') || 'Локацію не вказано'}</span></p></div><span className="direct-job-arrangement">{job.remote === 'unknown' ? 'Не вказано' : job.remote}</span></div>
            <div className="mt-5 flex flex-wrap gap-2 border-t border-(--border)/60 pt-4"><JobActions job={job} jobs={jobs} applications={applications} busy={busy} statusLabels={statusLabels} onAction={onAction} onApplications={onApplications}/></div>
          </div>
        </div>
      </TiltCard>)}
    </Stagger>
    {jobs.length > limit ? <Button variant="outline" onClick={()=>setLimit(n=>n+100)}>Показати ще · {jobs.length-limit}</Button> : null}
  </>;
});

export function DirectJobCards(props: Props) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const selected = props.jobs.find(job => job.id === selectedId);
  const { loadJob } = props;
  const [loaded, setLoaded] = useState<{ id: string; description: string } | null>(null);
  const [failedId, setFailedId] = useState<string | null>(null);
  useEffect(() => {
    if (!open || !selectedId) return;
    let cancelled = false;
    loadJob(selectedId).then(job => { if (!cancelled) setLoaded({ id: job.id, description: job.description }); }).catch(() => { if (!cancelled) setFailedId(selectedId); });
    return () => { cancelled = true; };
  }, [open, selectedId, loadJob]);
  const description = loaded?.id === selectedId ? loaded.description : null;
  const failed = failedId === selectedId;
  const onOpen = useCallback((job: SnapshotJob) => { setSelectedId(job.id); setOpen(true); }, []);
  return <>
    <JobGrid jobs={props.jobs} applications={props.applications} busy={props.busy} statusLabels={props.statusLabels} onAction={props.onAction} onApplications={props.onApplications} onOpen={onOpen} />
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-2xl data-[state=open]:duration-150 data-[state=closed]:duration-100 data-[state=open]:zoom-in-100 data-[state=closed]:zoom-out-100">
        {selected ? <><p className="text-sm text-(--muted)">{selected.company} · {selected.remote === 'unknown' ? 'Формат не вказано' : selected.remote}</p><DialogTitle className="text-xl leading-snug">{selected.title}</DialogTitle><p className="text-xs text-(--muted)">Знайдено: {date(selected.firstSeen)}</p><div className="flex flex-wrap gap-2">{selected.match.technologies.map(t => <span className="direct-job-tech" key={t}>{t}</span>)}</div>{flagsOf(selected).map(f => <p key={f.kind} className="text-sm"><span className="direct-job-flag">{FLAG_LABELS[f.kind]}</span> <span className="text-(--muted)">{f.evidence}</span></p>)}<p className="text-sm font-medium">{selected.match.reason}</p>{selected.match.evidence.map((e, i) => <blockquote key={i} className="border-l-2 border-emerald-400 pl-3 text-sm text-(--muted)">{e}</blockquote>)}<p className="whitespace-pre-wrap text-sm leading-relaxed">{description !== null ? (description || 'Повний опис не отримано — перевір за посиланням.') : failed ? 'Не вдалося завантажити опис — перевір за посиланням.' : 'Завантажуємо опис…'}</p><div className="flex flex-wrap gap-2"><JobActions {...props} job={selected}/><Button size="sm" variant="ghost" asChild><a href={selected.url} target="_blank" rel="noreferrer">Сайт компанії<ArrowUpRight size={14} /></a></Button></div></> : <DialogTitle className="sr-only">Вакансія</DialogTitle>}
      </DialogContent>
    </Dialog>
  </>;
}
