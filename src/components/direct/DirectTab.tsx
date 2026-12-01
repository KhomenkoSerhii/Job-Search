"use client";
import { useState, useMemo } from 'react';
import { Radio, Search } from 'lucide-react';
import { filterJobs, startupIds } from "@/lib/direct/filter";
import { DirectJobCards } from "./DirectJobCards";
import { DirectCardSkeletons, FilterRowSkeleton, LoadingStatus } from '@/components/ui/skeletons';
import { Panel } from '@/components/layout/Panel';
import { Input } from '@/components/ui/input';
import { useDirectData, useScanPump } from './useDirectData';
import { useDirectNotifier } from './useDirectNotifier';
import { DirectLogin } from './DirectLogin';
import { applicationStatusLabels as labels } from './labels';
export default function DirectTab({onOpenApplications}:{onOpenApplications:()=>void}){
 const {data,error,busy,needsLogin,action,login,loadJob}=useDirectData();
 const [query,setQuery]=useState(''),[onlyNew,setOnlyNew]=useState(false),[onlyRemote,setOnlyRemote]=useState(false),[showReview,setShowReview]=useState(false),[hideFlagged,setHideFlagged]=useState(false),[uaEuOnly,setUaEuOnly]=useState(true);
 const jobs=useMemo(()=>{if(!data)return [];const st=startupIds(data.sources);return filterJobs(data.jobs.filter(j=>!st.has(j.sourceId)),{query,showReview,onlyNew,onlyRemote,hideFlagged,uaEuOnly});},[data,showReview,onlyNew,onlyRemote,hideFlagged,uaEuOnly,query]);
 useDirectNotifier(data);
 useScanPump((['main','startups'] as const).filter(l=>data?.lanes[l]?.status==='running'));
 if(needsLogin)return <DirectLogin onLogin={login} error={error}/>;
 if(!data)return error?<Panel title="Прямі" icon={<Radio size={15}/>}><p role="status" className="text-sm">{error}</p></Panel>:<section className="space-y-5"><LoadingStatus/><FilterRowSkeleton/><DirectCardSkeletons count={6}/></section>;
 return <section className="space-y-5">
  {error?<div role="alert" className="rounded-lg border border-red-400/40 bg-red-500/5 p-3 text-sm text-red-600">{error}</div>:null}
  <div className="flex flex-wrap items-center gap-4"><label className="relative min-w-60 flex-1"><Search className="absolute left-3 top-2.5 text-(--muted)" size={15}/><Input aria-label="Пошук" placeholder='Назва, компанія, технологія…' value={query} onChange={e=>setQuery(e.target.value)} className="pl-9"/></label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={onlyNew} onChange={e=>setOnlyNew(e.target.checked)}/>Лише нові</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={onlyRemote} onChange={e=>setOnlyRemote(e.target.checked)}/>Лише remote</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={uaEuOnly} onChange={e=>setUaEuOnly(e.target.checked)}/>Лише Україна / Європа</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showReview} onChange={e=>setShowReview(e.target.checked)}/>Сумнівні збіги</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={hideFlagged} onChange={e=>setHideFlagged(e.target.checked)}/>Сховати з червоними прапорцями</label></div>
  <div className="space-y-4"><p className="text-xs text-(--muted)">{jobs.length} результатів · Перша перевірка формує базу. Новими стають вакансії, що з’явилися після неї.</p><DirectJobCards jobs={jobs} applications={data.applications} busy={busy} statusLabels={labels} onAction={action} loadJob={loadJob} onApplications={onOpenApplications}/></div>
 </section>;
}
