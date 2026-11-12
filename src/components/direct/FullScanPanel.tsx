"use client";
import { Button } from '@/components/ui/button';
import type { FullScanMeta } from '@/lib/direct/types';
const panel='rounded-xl border border-(--border) bg-(--card) p-5';
const when=(v:string)=>new Date(v).toLocaleString('uk-UA');
/** Start / pause / resume control and status of one scan lane's full scan. */
export function FullScanPanel({scan,busy,title,description,startLabel,onAction}:{scan?:FullScanMeta|null;busy:boolean;title:string;description:string;startLabel:string;onAction:(action:'full_start'|'full_pause'|'full_resume')=>void}){
 return <div className={panel}>
  <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold">{title}</h3><p className="mt-1 text-sm text-(--muted)">{description}</p></div>
  <div className="flex flex-wrap gap-2">{!scan||scan.status==='completed'?<Button disabled={busy} onClick={()=>onAction('full_start')}>{startLabel}</Button>:<Button disabled={busy} variant="outline" onClick={()=>onAction(scan.status==='running'?'full_pause':'full_resume')}>{scan.status==='running'?'Пауза обходу':'Продовжити обхід'}</Button>}</div></div>
  {scan?<div className="mt-4 text-sm"><span>{scan.status==='completed'?'Обхід завершено':scan.status==='paused'?'Обхід на паузі':'Обхід триває'}</span><div className="mt-2 flex flex-wrap gap-4 text-xs text-(--muted)"><span>Початок: {when(scan.startedAt)}</span>{scan.finishedAt?<span>Завершено: {when(scan.finishedAt)}</span>:null}</div>{scan.status==='paused'?<p className="mt-2 text-xs text-(--muted)">Поточна партія може завершитися; нові партії не запускаються.</p>:null}</div>:null}
 </div>;
}
