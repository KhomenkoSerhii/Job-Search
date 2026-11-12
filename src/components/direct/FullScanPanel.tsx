"use client";
import { Button } from '@/components/ui/button';
import type { FullScan } from '@/lib/direct/types';
const panel='rounded-xl border border-(--border) bg-(--card) p-5';
/** Start / pause / resume control and progress of one scan lane's full scan. */
export function FullScanPanel({scan,busy,title,description,startLabel,onAction}:{scan?:FullScan;busy:boolean;title:string;description:string;startLabel:string;onAction:(action:'full_start'|'full_pause'|'full_resume')=>void}){
 const done=scan?Object.keys(scan.completed).length:0,results=scan?Object.values(scan.completed):[];
 return <div className={panel}>
  <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="font-semibold">{title}</h3><p className="mt-1 text-sm text-(--muted)">{description}</p></div>
  <div className="flex flex-wrap gap-2">{!scan||scan.status==='completed'?<Button disabled={busy} onClick={()=>onAction('full_start')}>{startLabel}</Button>:<Button disabled={busy} variant="outline" onClick={()=>onAction(scan.status==='running'?'full_pause':'full_resume')}>{scan.status==='running'?'Пауза обходу':'Продовжити обхід'}</Button>}</div></div>
  {scan?<div className="mt-4"><div className="mb-2 flex flex-wrap justify-between gap-2 text-sm"><span>{scan.status==='completed'?'Обхід завершено':scan.status==='paused'?'Обхід на паузі':'Обхід триває'} · {done} / {scan.sourceIds.length}</span><span>Залишилося: {scan.sourceIds.length-done}</span></div><progress className="h-2 w-full accent-(--accent-2)" aria-label={`Прогрес: ${title}`} max={Math.max(1,scan.sourceIds.length)} value={done}/><div className="mt-2 flex flex-wrap gap-4 text-xs text-(--muted)"><span>Успішно: {results.filter(x=>x==='ok').length}</span><span>Не вдалося прочитати: {results.filter(x=>x==='error').length}</span><span>Пропущено: {results.filter(x=>x==='skipped').length}</span></div>{scan.status==='paused'?<p className="mt-2 text-xs text-(--muted)">Поточна партія може завершитися; нові партії не запускаються.</p>:null}</div>:null}
 </div>;
}
