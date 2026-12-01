"use client";
import { useState } from 'react';
import { ArrowUpRight, CheckCircle2, Send, Trash2 } from 'lucide-react';
import { useNow } from '@/hooks/useNow';
import { RowSkeletons, LoadingStatus } from '@/components/ui/skeletons';
import { Panel } from '@/components/layout/Panel';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useDirectData } from './useDirectData';
import { DirectLogin } from './DirectLogin';
import { applicationStatusLabels as labels, formatTime as time } from './labels';
/** Applications list. */
export default function ApplyTab(){
 const now=useNow(15000);
 const {data,error,busy,needsLogin,action,login}=useDirectData();
 const [answers,setAnswers]=useState<Record<string,Record<string,string>>>({});
 if(needsLogin)return <DirectLogin onLogin={login} error={error}/>;
 if(!data)return <Panel title="Заявки" icon={<Send size={15}/>}>{error?<p role="status" className="text-sm">{error}</p>:<><LoadingStatus/><RowSkeletons count={3}/></>}</Panel>;
 const running=!!data.workerHeartbeat&&now-Date.parse(data.workerHeartbeat)<300000;
 const waiting=data.applications.filter(a=>a.status==='queued').length;
 return <section className="space-y-5">
  {error?<div role="alert" className="rounded-lg border border-red-400/40 bg-red-500/5 p-3 text-sm text-red-600">{error}</div>:null}
  {waiting&&!running?<p role="status" className="rounded-lg border border-amber-400/40 bg-amber-500/5 p-3 text-sm">У черзі {waiting}. Форми заповнює локальний worker, зараз він не запущений. Запусти <code>npm run direct:worker</code> на своєму комп’ютері.</p>:null}
  <div className="space-y-3">{!data.applications.length?<div className="card-surface py-10 text-center"><Send className="mx-auto mb-3 text-(--accent-2)"/><p>Заявок ще немає. Підготуй першу у вкладці «Вхідні › Прямі» або «Вхідні › Стартапи».</p></div>:null}{[...data.applications].reverse().map(a=>{const job=data.jobs.find(j=>j.id===a.jobId);return <article key={a.id} className="card-surface p-5"><div className="flex flex-wrap justify-between gap-3"><h3 className="font-semibold">{job?.company} · {job?.title}</h3><span className="text-sm">{a.status==='submitted'?<CheckCircle2 className="mr-1 inline text-emerald-500" size={15}/>:null}{labels[a.status]}</span></div><p className="my-2 text-sm text-(--muted)">{a.message}</p>{a.proof?<blockquote className="my-3 border-l-2 border-emerald-500 pl-3 text-sm">{a.proof}</blockquote>:null}{a.status==='needs_input'&&a.fields?.length?<div className="my-4 space-y-3">{[...new Set(a.fields)].map(f=><label key={f} className="block text-sm">{f}<Input className="mt-1" value={answers[a.id]?.[f]??a.answers[f]??''} onChange={e=>setAnswers(x=>({...x,[a.id]:{...x[a.id],[f]:e.target.value}}))}/></label>)}<Button disabled={busy} variant="outline" onClick={()=>action({action:'answers',id:a.id,answers:answers[a.id]||a.answers})}>Зберегти відповіді</Button></div>:null}<div className="flex flex-wrap gap-2">{['ready','needs_input','cancelled'].includes(a.status)?<Button disabled={busy} onClick={()=>action({action:'apply',jobId:a.jobId})}>Подати з поточними відповідями</Button>:null}{['queued','ready','needs_input'].includes(a.status)?<Button disabled={busy} variant="outline" onClick={()=>action({action:'cancel',id:a.id})}>Скасувати</Button>:null}{!['processing','submitting'].includes(a.status)?<Button disabled={busy} variant="ghost" aria-label={`Видалити заявку ${job?.company} · ${job?.title}`} onClick={()=>{if(window.confirm('Видалити цю заявку? Її історія зникне, вакансію можна буде підготувати знову.'))void action({action:'delete_application',id:a.id});}}><Trash2 size={14}/> Видалити</Button>:null}{job?<Button variant="ghost" asChild><a href={job.applyUrl} target="_blank" rel="noreferrer">Відкрити форму <ArrowUpRight size={14}/></a></Button>:null}</div><p className="mt-3 text-xs text-(--muted)">{time(a.updatedAt)}</p></article>;})}</div>
 </section>;
}
