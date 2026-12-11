"use client";
import { useRef, useState } from 'react';
import { Radio, RefreshCw, Rocket, Search, Play, Pause } from 'lucide-react';
import { sourceIssue, issueLabels } from "@/lib/direct/issues";
import { startupIds } from "@/lib/direct/filter";
import { refreshStatus } from '@/lib/direct/startups-refresh';
import { FullScanPanel } from "./FullScanPanel";
import { useNow } from '@/hooks/useNow';
import { TileSkeletons, TextSkeleton, LoadingStatus } from '@/components/ui/skeletons';
import { Panel, PanelFooter } from '@/components/layout/Panel';
import { StatTiles } from '@/components/layout/StatTiles';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useDirectData } from './useDirectData';
import { useDirectNotifier } from './useDirectNotifier';
import { TickLog } from './TickLog';
import { StatsPanel } from './StatsPanel';
import { formatTime as time } from './labels';
import type { Candidate } from '@/lib/direct/types';
/** Monitor: scan status, full scans, startup sources, source catalog and the CV used for auto-apply. */
export default function MonitorTab(){
 const now=useNow(15000);
 const {data,error,busy,needsLogin,isDemo,reload,action,logout}=useDirectData();
 const [localError,setError]=useState('');
 const [query,setQuery]=useState('');
 const [candidateDraft,setCandidate]=useState<Candidate|null>(null);
 const cvInput=useRef<HTMLInputElement>(null);
 const [notifications,setNotifications]=useDirectNotifier(data);
 if(needsLogin)return <p role="status" className="py-10 text-center text-sm text-(--muted)">Сесія закінчилась, переходимо до входу…</p>;
 if(!data)return error?<Panel title="Монітор" icon={<Radio size={15}/>}><p role="status" className="text-sm">{error}</p></Panel>:<section className="space-y-5"><LoadingStatus/><TileSkeletons count={4}/><Panel title="Монітор" icon={<Radio size={15}/>}><TextSkeleton lines={3}/></Panel><Panel title="Дані для заявки"><TextSkeleton lines={4}/></Panel></section>;
 const candidate=candidateDraft??data.candidate;
 const running=!!data.workerHeartbeat&&now-Date.parse(data.workerHeartbeat)<300000;
 const st=startupIds(data.sources);
 const catalogSources=data.sources.filter(s=>!st.has(s.id)&&`${s.name} ${s.url} ${s.ats||''} ${s.error||''}`.toLowerCase().includes(query.toLowerCase()));
 const sources=data.sources.filter(s=>st.has(s.id)),rs=refreshStatus(data.startupsRefresh??undefined),r=data.startupsRefresh;
 const refreshText=rs==='running'?'Збираємо стартапи… це займає ~7 хвилин':rs==='done'?`Список оновлено: ${new Date(r?.finishedAt||r?.startedAt||'').toLocaleString('uk-UA')}, ${r?.count??0} стартапів. Нові з’являться після наступних перевірок.`:rs==='error'?`Не вдалося оновити: ${r?.error||'невідома помилка'}`:rs==='stale'?'Не вдалося оновити: Оновлення перервалося':'';
 return <section className="space-y-5">
  <Panel title="Монітор" icon={<Radio size={15}/>} bodyClassName="space-y-4" footer={<PanelFooter
   start={<><Button variant="outline" disabled={isDemo} title={isDemo?'Недоступно в гостьовому режимі':undefined} onClick={async()=>{if(!('Notification' in window)){setError('Цей браузер не підтримує сповіщення');return;}if(notifications){setNotifications(false);return;}const permission=await Notification.requestPermission();setNotifications(permission==='granted');if(permission!=='granted')setError('Сповіщення не дозволені. Їх можна ввімкнути в налаштуваннях браузера.');}}>{notifications?'Вимкнути сповіщення':'Сповіщати про нові збіги'}</Button><Button disabled={busy} variant="ghost" onClick={()=>void logout()}>Вийти</Button></>}
   end={<><Button disabled={busy||isDemo} title={isDemo?'Недоступно в гостьовому режимі':undefined} variant="outline" onClick={()=>action({action:'settings',monitoring:!data.settings.monitoring})}>{data.settings.monitoring?<Pause size={14}/>:<Play size={14}/>} {data.settings.monitoring?'Пауза моніторингу':'Увімкнути моніторинг'}</Button><Button disabled={busy||isDemo} title={isDemo?'Недоступно в гостьовому режимі':undefined} onClick={()=>action({action:'scan'})}><RefreshCw size={busy?'animate-spin':''}/>Перевірити зараз</Button></>}/>}>
   <div><h3 className="text-2xl font-semibold tracking-tight">Ближче до першої заявки</h3><p className="mt-2 max-w-2xl text-sm text-(--muted)">Вакансії з сайтів компаній. React та твій стек, remote — у пріоритеті.</p></div>
   <StatTiles items={[{value:data.sources.filter(s=>s.status==='ok').length,label:'джерел успішно читаються'},{value:data.jobs.filter(j=>j.isNew&&!j.closed&&j.match.kind==='match').length,label:'нових збігів',tone:'accent'},{value:data.applications.filter(a=>a.status==='submitted').length,label:'заявок підтверджено',tone:'ok'},{value:data.sources.length,label:'сайтів у базі'}]}/>
   <p className="text-sm">Перевірки запускаються в GitHub Actions кожні 10 хв, навіть коли вкладка закрита. ATS-джерела компаній — раз на {data.settings.intervalMinutes} хв, сайти компаній — раз на 12 год, стартапи — раз на годину. «Перевірити зараз» запускає їх одразу, результати з’являться за кілька хвилин.</p>
   <div className="flex flex-wrap gap-3 text-xs">{Object.entries(issueLabels).map(([key,label])=><span key={key}>{label}: {data.sources.filter(s=>s.status!=='ok'&&s.error&&sourceIssue(s.error)===key).length}</span>)}</div>
   <p className="text-xs text-(--muted)">Ці помилки означають, що вакансії не вдалося отримати, а не що їх немає. Для сайтів без парсера потрібне окреме підключення. Лічильник повного обходу — результат того обходу; поточні стани можуть змінюватися.</p>
   <p className="text-xs text-(--muted)">Сповіщення діють, поки відкриті Вхідні або Монітор. Фонові перевірки працюють на сервері. Першість серед усіх кандидатів гарантувати неможливо.</p>
  </Panel>
  {isDemo?null:<StatsPanel/>}
  <FullScanPanel scan={data.lanes.main} progress={data.progress.main} busy={busy||isDemo} title="Повний обхід бази" description="Старі вакансії видаляються, усі ввімкнені компанії скануються заново в GitHub Actions, це займає близько години. Стартапи не зачіпаються. Подача заявок на паузі." startLabel="Просканувати всю базу" onAction={a=>void action({action:a})}/>
  <TickLog ticks={data.ticks}/>
  {error||localError?<div role="alert" className="rounded-lg border border-red-400/40 bg-red-500/5 p-3 text-sm text-red-600">{error||localError}</div>:null}
  <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-(--muted)"><span className="flex items-center gap-2">{data.settings.autoApply?<span className={`h-2 w-2 rounded-full ${running?'bg-emerald-500':'bg-amber-500'}`}/>:null}{data.settings.autoApply?(running?'Worker автоподачі на зв’язку':'Worker автоподачі не запущений — заявки чекають')+' · ':''}Останній цикл: {time(data.lastScan??undefined)} · Наступний ≈ {data.lastScan?time(new Date(Date.parse(data.lastScan)+600000).toISOString()):'—'}</span><span>Інтервал джерела: {data.settings.intervalMinutes} хв · Автоподача: {data.settings.autoApply?'увімкнена':'вимкнена'}</span></div>
  <Panel title="Стартапи: джерела" icon={<Rocket size={16}/>} count={sources.length} footer={<PanelFooter end={<Button disabled={busy||isDemo||rs==='running'} title={isDemo?'Недоступно в гостьовому режимі':undefined} onClick={()=>void action({action:'startups_refresh'})}><RefreshCw size={14} className={rs==='running'?'animate-spin':''}/>Оновити список стартапів</Button>}/>}>
   <p className="text-sm text-(--muted)">Джерел: {sources.length} · читаються: {sources.filter(s=>s.status==='ok').length}{!sources.length?'. Додай research/startups/startups.json — джерела з’являться після наступної перевірки.':''}</p>
   {refreshText?<p className={`mt-2 text-sm ${rs==='error'||rs==='stale'?'text-red-500':'text-(--muted)'}`} role="status">{refreshText}</p>:null}
  </Panel>
  <FullScanPanel scan={data.lanes.startups} progress={data.progress.startups} busy={busy||isDemo} title="Повний обхід стартапів" description="Вакансії стартапів видаляються, усі стартапи скануються заново в GitHub Actions. Прямі вакансії не зачіпаються. Подача заявок на паузі." startLabel="Просканувати всі стартапи" onAction={a=>void action({action:a,lane:'startups'})}/>
  <Panel title="Джерела" count={catalogSources.length} collapsible defaultOpen={false}><div className="space-y-5">
<label className="relative block"><Search className="absolute left-3 top-2.5 text-(--muted)" size={15}/><Input aria-label="Пошук джерел" placeholder="Назва компанії, сайт або помилка…" value={query} onChange={e=>setQuery(e.target.value)} className="pl-9"/></label>
<div><p className="mb-4 text-sm text-(--muted)">{catalogSources.length} сайтів із каталогу на {data.totalCatalog.toLocaleString('uk-UA')} записів. «Перевірено» означає, що пряме джерело вакансій читається. Для решти система шукає кар’єрну сторінку або показує причину помилки.</p><div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead><tr className="border-b border-(--border) text-xs text-(--muted)"><th className="pb-3">Компанія</th><th>Джерело</th><th>Стан</th><th>Перевірка</th><th/></tr></thead><tbody>{catalogSources.slice(0,100).map(s=><tr key={s.id} className="border-b border-(--border)"><td className="py-3 pr-3 font-medium">{s.name}</td><td className="max-w-64 truncate pr-3"><a href={s.url} target="_blank" rel="noreferrer" className="underline">{s.ats||new URL(s.url).hostname}</a></td><td className="max-w-72 py-2 pr-3">{s.status==='ok'?`Перевірено · ${s.count} вакансій`:s.status==='pending'?'Очікує перевірки':s.error}<div className="text-xs text-(--muted)">{!s.enabled?'Призупинено':''}</div></td><td className="whitespace-nowrap pr-3 text-xs text-(--muted)">{time(s.lastChecked)}</td><td className="flex gap-1"><Button size="sm" variant="ghost" disabled={busy||!s.enabled} onClick={()=>action({action:'scan_source',id:s.id})}>Перевірити</Button><Button size="sm" variant="ghost" disabled={busy} onClick={()=>action({action:'source',id:s.id,enabled:!s.enabled})}>{s.enabled?'Пауза':'Увімкнути'}</Button></td></tr>)}</tbody></table></div>{catalogSources.length>100?<p className="mt-3 text-xs text-(--muted)">Показано 100 із {catalogSources.length}. Скористайся пошуком.</p>:null}</div>
  </div></Panel>
  <Panel title="CV і подача" collapsible defaultOpen={false}>
<div className="grid gap-5 lg:grid-cols-2"><div className="space-y-5"><Panel title="Дані для заявки" bodyClassName="space-y-3" footer={<PanelFooter end={<Button disabled={busy} onClick={()=>action({action:'candidate',...candidate})}>Зберегти дані</Button>}/>}>{([['name','Повне ім’я'],['email','Email'],['phone','Телефон (якщо потрібен)'],['linkedin','LinkedIn'],['github','GitHub'],['location','Поточне місто']] as const).map(([k,label])=><label className="block text-sm" key={k}>{label}<Input className="mt-1" value={candidate[k]} onChange={e=>setCandidate({...candidate,[k]:e.target.value})}/></label>)}</Panel><Panel title="Резюме" footer={<PanelFooter end={<Button type="button" disabled={busy} onClick={()=>cvInput.current?.click()}>Завантажити CV</Button>}/>}><p className="text-sm">Резюме: {data.candidate.resumeName||'не завантажено'}</p><input ref={cvInput} className="sr-only" aria-label="Резюме (PDF)" type="file" accept="application/pdf" onChange={async e=>{const file=e.target.files?.[0];if(!file)return;const form=new FormData();form.append('resume',file);try{const r=await fetch('/api/direct',{method:'POST',body:form});const d=await r.json();if(!r.ok)throw new Error(d.error);await reload();}catch(e){setError(String(e instanceof Error?e.message:e));}}}/></Panel></div><div className="space-y-5"><Panel title="Автоматична подача"><label className="flex items-center gap-3 font-medium"><input type="checkbox" disabled={busy} checked={data.settings.autoApply} onChange={e=>action({action:'settings',autoApply:e.target.checked})}/>Подаватися на нові відповідні вакансії</label><p className="mt-3 text-sm text-(--muted)">Лише нові React frontend-збіги після першої перевірки джерела. Старі вакансії можна подати окремо. CAPTCHA, додаткові запитання й непідтримувані форми потраплять у «Потрібна увага».</p><div className="mt-4 grid grid-cols-2 gap-3"><label className="text-sm">Ліміт на день<Input type="number" min={1} max={100} value={data.settings.dailyLimit} onChange={e=>action({action:'settings',dailyLimit:Number(e.target.value)})}/></label><label className="text-sm">Інтервал, хв<Input type="number" min={10} max={1440} value={data.settings.intervalMinutes} onChange={e=>action({action:'settings',intervalMinutes:Number(e.target.value)})}/></label></div></Panel><Panel title="Профіль відповідності"><p className="text-sm leading-6">React · TypeScript · JavaScript · Next.js · Redux<br/>Node.js · MongoDB · GraphQL · REST · Socket.IO</p><p className="mt-3 text-sm">AI-native інженер: ролі на кшталт AI Engineer, AI Product Engineer чи AI-native Full-Stack, де є TypeScript, JavaScript, Node.js або React.</p><p className="mt-3 text-sm text-(--muted)">Інші технології з CV підсилюють збіг. Backend — лише із суттєвими frontend-обов’язками. Remote має пріоритет; зарплата й рівень не фільтруються.</p></Panel><p className="text-xs text-(--muted)">Перевірки працюють на сервері, закривати вкладку можна.</p></div></div>
  </Panel>
 </section>;
}
