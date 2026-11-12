"use client";
import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import { Rocket, Search, RefreshCw } from 'lucide-react';
import { filterJobs, startupIds } from "@/lib/direct/filter";
import { DirectJobCards } from "./DirectJobCards";
import { FullScanPanel } from "./FullScanPanel";
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { refreshStatus } from '@/lib/direct/startups-refresh';
import type { DirectState, DirectSource, ApplicationStatus } from '@/lib/direct/types';
type ViewState=Omit<DirectState,'sources'>&{sources:Omit<DirectSource,'known'>[]};
const labels:Record<ApplicationStatus,string>={queued:'У черзі',processing:'Перевіряємо форму',needs_input:'Потрібна увага',ready:'Готова до подачі',submitting:'Відправляємо',submitted:'Надіслано',uncertain:'Перевірити отримання',cancelled:'Скасовано'};
const panel='rounded-xl border border-(--border) bg-(--card) p-5';
export default function StartupsTab(){
 const [data,setData]=useState<ViewState|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false),[query,setQuery]=useState(''),[onlyNew,setOnlyNew]=useState(false),[onlyRemote,setOnlyRemote]=useState(false),[showReview,setShowReview]=useState(false),[hideFlagged,setHideFlagged]=useState(false),[uaEuOnly,setUaEuOnly]=useState(true);
 const requestId=useRef(0);
 const load=useCallback(async()=>{const id=++requestId.current;try{const r=await fetch('/api/direct',{cache:'no-store',signal:AbortSignal.timeout(15000)});const d=await r.json();if(!r.ok)throw new Error(d.error);if(id!==requestId.current)return;setData(previous=>{if(!previous)return d;return {...d,jobs:JSON.stringify(previous.jobs)===JSON.stringify(d.jobs)?previous.jobs:d.jobs,applications:JSON.stringify(previous.applications)===JSON.stringify(d.applications)?previous.applications:d.applications};});}catch(e){setError(String(e instanceof Error?e.message:e));}},[]);
 useEffect(()=>{const initial=setTimeout(()=>void load(),0);const id=setInterval(()=>void load(),15000);return()=>{clearTimeout(initial);clearInterval(id);};},[load]);
 const action=useCallback(async (body:Record<string,unknown>)=>{setBusy(true);setError('');try{const r=await fetch('/api/direct',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});const d=await r.json();if(!r.ok)throw new Error(d.error);await load();}catch(e){setError(String(e instanceof Error?e.message:e));}finally{setBusy(false);}},[load]);
 const onApplications=useCallback(()=>{},[]);
 const st=useMemo(()=>startupIds(data?.sources||[]),[data?.sources]);
 const jobs=useMemo(()=>data?filterJobs(data.jobs.filter(j=>st.has(j.sourceId)),{query,showReview,onlyNew,onlyRemote,hideFlagged,uaEuOnly}):[],[data,st,showReview,onlyNew,onlyRemote,hideFlagged,uaEuOnly,query]);
 if(!data)return <div className={panel} role="status">{error||'Завантажуємо стартапи…'}</div>;
 const sources=data.sources.filter(s=>st.has(s.id)),rs=refreshStatus(data.startupsRefresh),r=data.startupsRefresh;
 const refreshText=rs==='running'?'Збираємо стартапи… це займає ~7 хвилин':rs==='done'?`Список оновлено: ${new Date(r?.finishedAt||r?.startedAt||'').toLocaleString('uk-UA')}, ${r?.count??0} стартапів. Нові з’являться після наступних перевірок.`:rs==='error'?`Не вдалося оновити: ${r?.error||'невідома помилка'}`:rs==='stale'?'Не вдалося оновити: Оновлення перервалося':'';
 return <section className="space-y-4">
  <div className={`${panel} border-t-4 border-t-(--accent-2)`}>
   <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="flex items-center gap-2 text-lg font-semibold"><Rocket size={18}/> Стартапи</h2><Button size="sm" variant="outline" disabled={busy||rs==='running'} onClick={()=>void action({action:'startups_refresh'})}><RefreshCw size={14} className={rs==='running'?'animate-spin':''}/>Оновити список стартапів</Button></div>
   <p className="mt-1 text-sm text-(--muted)">Джерел: {sources.length} · читаються: {sources.filter(s=>s.status==='ok').length} · вакансій показано: {jobs.length}{!sources.length?'. Додай research/startups/startups.json — джерела з’являться після наступної перевірки.':''}</p>
   {refreshText?<p className={`mt-2 text-sm ${rs==='error'||rs==='stale'?'text-red-500':'text-(--muted)'}`} role="status">{refreshText}</p>:null}
   {error?<p className="mt-2 text-sm text-red-500" role="alert">{error}</p>:null}
  </div>
  <FullScanPanel scan={data.startupsScan?.fullScan} busy={busy} title="Повний обхід стартапів" description="Вакансії стартапів видаляються, усі стартапи скануються заново партіями по 10. Прямі вакансії не зачіпаються. Подача заявок на паузі." startLabel="Просканувати всі стартапи" onAction={a=>void action({action:a,lane:'startups'})}/>
  <div className="flex flex-wrap items-center gap-4"><label className="relative min-w-60 flex-1"><Search className="absolute left-3 top-2.5 text-(--muted)" size={15}/><Input aria-label="Пошук" placeholder="Назва, компанія, технологія…" value={query} onChange={e=>setQuery(e.target.value)} className="pl-9"/></label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={onlyNew} onChange={e=>setOnlyNew(e.target.checked)}/>Лише нові</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={onlyRemote} onChange={e=>setOnlyRemote(e.target.checked)}/>Лише remote</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={uaEuOnly} onChange={e=>setUaEuOnly(e.target.checked)}/>Лише Україна / Європа</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showReview} onChange={e=>setShowReview(e.target.checked)}/>Сумнівні збіги</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={hideFlagged} onChange={e=>setHideFlagged(e.target.checked)}/>Сховати з червоними прапорцями</label></div>
  <DirectJobCards jobs={jobs} applications={data.applications} busy={busy} statusLabels={labels} onAction={action} onApplications={onApplications}/>
 </section>;
}
