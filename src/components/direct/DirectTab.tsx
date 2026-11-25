"use client";
import { useEffect, useState, useMemo, useRef } from 'react';
import { Radio, RefreshCw, Search, Play, Pause } from 'lucide-react';
import { sourceIssue, issueLabels } from "@/lib/direct/issues";
import { filterJobs, startupIds } from "@/lib/direct/filter";
import { DirectJobCards } from "./DirectJobCards";
import { FullScanPanel } from "./FullScanPanel";
import { useNow } from '@/hooks/useNow';
import { Panel, PanelFooter } from '@/components/layout/Panel';
import { StatTiles } from '@/components/layout/StatTiles';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useDirectData, useScanPump } from './useDirectData';
import { DirectLogin } from './DirectLogin';
import { TickLog } from './TickLog';
import { applicationStatusLabels as labels, formatTime as time } from './labels';
export default function DirectTab({onOpenApplications}:{onOpenApplications:()=>void}){
 const now=useNow(15000);
 const {data,error,busy,needsLogin,action,login,logout,loadJob}=useDirectData();
 const [localError,setError]=useState('');
 const [query,setQuery]=useState(''),[onlyNew,setOnlyNew]=useState(false),[onlyRemote,setOnlyRemote]=useState(false),[showReview,setShowReview]=useState(false),[hideFlagged,setHideFlagged]=useState(false),[uaEuOnly,setUaEuOnly]=useState(true);
 const notified=useRef<Set<string>|null>(null);
 const [notifications,setNotifications]=useState(false);
 const runningLanes=(['main','startups'] as const).filter(l=>data?.lanes[l]?.status==='running');
 useScanPump(runningLanes);
 const jobs=useMemo(()=>{if(!data)return [];const st=startupIds(data.sources);return filterJobs(data.jobs.filter(j=>!st.has(j.sourceId)),{query,showReview,onlyNew,onlyRemote,hideFlagged,uaEuOnly});},[data,showReview,onlyNew,onlyRemote,hideFlagged,uaEuOnly,query]);
 useEffect(()=>{
  if(!data)return;
  const fresh=data.jobs.filter(j=>j.isNew&&!j.viewed&&!j.closed&&j.match.kind==='match');
  if(notified.current===null){notified.current=new Set(fresh.map(j=>j.id));return;}
  const added=fresh.filter(j=>!notified.current!.has(j.id));
  for(const job of fresh)notified.current.add(job.id);
  if(notifications&&added.length&&Notification.permission==='granted'){const n=new Notification(`Нові вакансії: ${added.length}`,{body:added.slice(0,3).map(j=>`${j.company}: ${j.title}`).join('\n'),tag:'direct-watch'});n.onclick=()=>{window.focus();setOnlyNew(true);n.close();};}
 },[data,notifications]);
 if(needsLogin)return <DirectLogin onLogin={login} error={error}/>;
 if(!data)return <Panel title="DIRECT WATCH" icon={<Radio size={15}/>}><p role="status" className="text-sm">{error||'Завантажуємо прямі джерела…'}</p></Panel>;
 const running=!!data.workerHeartbeat&&now-Date.parse(data.workerHeartbeat)<300000;
 return <section className="space-y-5">
  <Panel title="DIRECT WATCH" icon={<Radio size={15}/>} bodyClassName="space-y-4" footer={<PanelFooter
   start={<><Button variant="outline" onClick={async()=>{if(!('Notification' in window)){setError('Цей браузер не підтримує сповіщення');return;}if(notifications){setNotifications(false);return;}const permission=await Notification.requestPermission();setNotifications(permission==='granted');if(permission!=='granted')setError('Сповіщення не дозволені. Їх можна ввімкнути в налаштуваннях браузера.');}}>{notifications?'Вимкнути сповіщення':'Сповіщати про нові збіги'}</Button><Button disabled={busy} variant="ghost" onClick={()=>void logout()}>Вийти</Button></>}
   end={<><Button disabled={busy} variant="outline" onClick={()=>action({action:'settings',monitoring:!data.settings.monitoring})}>{data.settings.monitoring?<Pause size={14}/>:<Play size={14}/>} {data.settings.monitoring?'Пауза моніторингу':'Увімкнути моніторинг'}</Button><Button disabled={busy} onClick={()=>action({action:'scan'})}><RefreshCw size={14} className={busy?'animate-spin':''}/>Перевірити зараз</Button></>}/>}>
   <div><h3 className="text-2xl font-semibold tracking-tight">Ближче до першої заявки</h3><p className="mt-2 max-w-2xl text-sm text-(--muted)">Вакансії з сайтів компаній. React та твій стек, remote — у пріоритеті.</p></div>
   <StatTiles items={[{value:data.sources.filter(s=>s.status==='ok').length,label:'джерел успішно читаються'},{value:data.jobs.filter(j=>j.isNew&&!j.closed&&j.match.kind==='match').length,label:'нових збігів',tone:'accent'},{value:data.applications.filter(a=>a.status==='submitted').length,label:'заявок підтверджено',tone:'ok'},{value:data.sources.length,label:'сайтів у базі'}]}/>
   <p className="text-sm">Перевірки працюють на сервері кожні ~10 хв, навіть коли вкладка закрита. ATS-джерела — раз на {data.settings.intervalMinutes} хв, сайти компаній — раз на 12 год.</p>
   <div className="flex flex-wrap gap-3 text-xs">{Object.entries(issueLabels).map(([key,label])=><span key={key}>{label}: {data.sources.filter(s=>s.status!=='ok'&&s.error&&sourceIssue(s.error)===key).length}</span>)}</div>
   <p className="text-xs text-(--muted)">Ці помилки означають, що вакансії не вдалося отримати, а не що їх немає. Для сайтів без парсера потрібне окреме підключення. Лічильник повного обходу — результат того обходу; поточні стани можуть змінюватися.</p>
   <p className="text-xs text-(--muted)">Сповіщення діють, поки відкрита вкладка DIRECT WATCH. Фонові перевірки працюють на сервері. Першість серед усіх кандидатів гарантувати неможливо.</p>
  </Panel>
  <FullScanPanel scan={data.lanes.main} progress={data.progress.main} busy={busy} title="Повний обхід бази" description="Старі вакансії видаляються, усі ввімкнені компанії скануються заново партіями до 40. Стартапи не зачіпаються. Подача заявок на паузі." startLabel="Просканувати всю базу" onAction={a=>void action({action:a})}/>
  <TickLog ticks={data.ticks}/>
  {error||localError?<div role="alert" className="rounded-lg border border-red-400/40 bg-red-500/5 p-3 text-sm text-red-600">{error||localError}</div>:null}
  <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-(--muted)"><span className="flex items-center gap-2">{data.settings.autoApply?<span className={`h-2 w-2 rounded-full ${running?'bg-emerald-500':'bg-amber-500'}`}/>:null}{data.settings.autoApply?(running?'Worker автоподачі на зв’язку':'Worker автоподачі не запущений — заявки чекають')+' · ':''}Останній цикл: {time(data.lastScan??undefined)} · Наступний ≈ {data.lastScan?time(new Date(Date.parse(data.lastScan)+600000).toISOString()):'—'}</span><span>Інтервал джерела: {data.settings.intervalMinutes} хв · Автоподача: {data.settings.autoApply?'увімкнена':'вимкнена'}</span></div>
  <div className="flex flex-wrap items-center gap-4"><label className="relative min-w-60 flex-1"><Search className="absolute left-3 top-2.5 text-(--muted)" size={15}/><Input aria-label="Пошук" placeholder='Назва, компанія, технологія…' value={query} onChange={e=>setQuery(e.target.value)} className="pl-9"/></label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={onlyNew} onChange={e=>setOnlyNew(e.target.checked)}/>Лише нові</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={onlyRemote} onChange={e=>setOnlyRemote(e.target.checked)}/>Лише remote</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={uaEuOnly} onChange={e=>setUaEuOnly(e.target.checked)}/>Лише Україна / Європа</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showReview} onChange={e=>setShowReview(e.target.checked)}/>Сумнівні збіги</label><label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={hideFlagged} onChange={e=>setHideFlagged(e.target.checked)}/>Сховати з червоними прапорцями</label></div>
  <div className="space-y-4"><p className="text-xs text-(--muted)">{jobs.length} результатів · Перша перевірка формує базу. Новими стають вакансії, що з’явилися після неї.</p><DirectJobCards jobs={jobs} applications={data.applications} busy={busy} statusLabels={labels} onAction={action} loadJob={loadJob} onApplications={onOpenApplications}/></div>
 </section>;
}
