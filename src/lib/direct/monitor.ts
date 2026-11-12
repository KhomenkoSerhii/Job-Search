import { randomUUID } from 'node:crypto';
import { canonical, douSlugs, idFor, readState, startupList, transaction } from './store';
import { matchJob } from './match';
import { fetchSource } from './sources';
import { withSourceDeadline } from './network';
import { sourceIssue } from './issues';
import type { DirectState, Application, DirectSource, Lane, LaneState } from './types';
export const LANES:Lane[]=['main','startups'];
export const laneOf=(source:Pick<DirectSource,'group'>):Lane=>source.group==='startups'?'startups':'main';
/** Lease and full-scan progress of a lane: the main lane lives in the top-level fields, the startups lane in state.startupsScan. */
export const laneState=(state:DirectState,lane:Lane):LaneState=>lane==='main'?state:(state.startupsScan??={});
export const fullScanRunning=(state:DirectState)=>state.fullScan?.status==='running'||state.startupsScan?.fullScan?.status==='running';
export function enqueue(state:DirectState,jobId:string,dispatch=true):void {
 const job=state.jobs.find(j=>j.id===jobId);if(!job||job.closed)throw new Error('Вакансія недоступна');
 if(state.applications.some(a=>a.jobId===jobId))throw new Error('Заявка для цієї вакансії вже є');
 const now=new Date().toISOString();state.applications.push({id:idFor('application:'+jobId),jobId,dispatch,status:'queued',createdAt:now,updatedAt:now,message:'У черзі на перевірку форми',answers:{}});
}
const STARTUP_RECHECK_MINUTES=60;
type ScanOptions={force?:boolean;sourceId?:string;queueApplications?:boolean;lane?:Lane};
async function runScan({force=false,sourceId,queueApplications=true,lane='main'}:ScanOptions={}):Promise<void> {
 let allowed=false; const leaseId=randomUUID(); const slugs=await douSlugs(),startups=await startupList();
 const state=await transaction(s=>{
  for(const src of s.sources)if(src.dou===undefined)src.dou=slugs.get(src.id)??'';
  for(const st of startups){
   const old=s.sources.find(x=>x.id===st.id);
   if(old){old.group='startups';old.ats??=st.ats;}else s.sources.push({id:st.id,name:st.name,url:st.url,ats:st.ats,enabled:true,status:'pending',known:{},group:'startups'});
  }
  // Startup sources belong to their own lane: drop them from a main full scan; still-pending ones are due right away.
  if(s.fullScan){const startupIds=new Set(s.sources.filter(x=>laneOf(x)==='startups').map(x=>x.id));if(s.fullScan.sourceIds.some(id=>startupIds.has(id))){const main=s.fullScan;for(const src of s.sources)if(startupIds.has(src.id)&&main.sourceIds.includes(src.id)&&!main.completed[src.id])src.nextCheck=undefined;main.sourceIds=main.sourceIds.filter(id=>!startupIds.has(id));for(const id of Object.keys(main.completed))if(startupIds.has(id))delete main.completed[id];if(main.status==='running'&&main.sourceIds.every(id=>main.completed[id])){main.status='completed';main.finishedAt=new Date().toISOString();}}}
  if(sourceId!==undefined){
   if(typeof sourceId!=="string"||!sourceId)throw new Error('Невалідне джерело');
   const source=s.sources.find(x=>x.id===sourceId);
   if(!source)throw new Error('Джерело не знайдено');
   if(!source.enabled)throw new Error('Джерело призупинено');
   lane=laneOf(source);const l=laneState(s,lane);
   if(l.scanLease&&l.scanLease>=Date.now())throw new Error('Перевірка вже триває');
   l.scanLease=Date.now()+240000;l.scanLeaseId=leaseId;allowed=true;return;
  }
  const l=laneState(s,lane);
  if((s.settings.monitoring||force||l.fullScan?.status==='running')&&(!l.scanLease||l.scanLease<Date.now())){l.scanLease=Date.now()+240000;l.scanLeaseId=leaseId;allowed=true;}
 });
 if(!allowed)return;
 try {
 const fullScan=laneState(state,lane).fullScan;
 const full=sourceId===undefined&&fullScan?.status==='running'?fullScan:undefined;
 const due=state.sources.filter(s=>s.enabled && laneOf(s)===lane && (!s.nextCheck||Date.parse(s.nextCheck)<=Date.now())).sort((a,b)=>(Date.parse(a.nextCheck||'')||0)-(Date.parse(b.nextCheck||'')||0));
 // Working sources have their own queue, independent of ATS and discovery failures.
 const selected=sourceId!==undefined?state.sources.filter(s=>s.id===sourceId):full?state.sources.filter(s=>laneOf(s)===lane&&full.sourceIds.includes(s.id)&&!full.completed[s.id]).slice(0,10):[...due.filter(s=>s.baseline||s.status==='ok').slice(0,8),...due.filter(s=>!s.baseline&&s.status!=='ok').slice(0,2)];
 const results=await Promise.allSettled(selected.map(source=>source.enabled?withSourceDeadline(()=>fetchSource(source)):Promise.resolve(null)));
 await transaction(s=>{
  const l=laneState(s,lane);
  if(l.scanLeaseId!==leaseId)return;
  const now=new Date().toISOString();if(sourceId===undefined)s.lastScan=now;
  results.forEach((result,i)=>{
   const src=s.sources.find(x=>x.id===selected[i].id)!;
   const run=full&&l.fullScan?.id===full.id?l.fullScan:undefined;
   if(result.status==='fulfilled'&&result.value===null){if(run)run.completed[src.id]='skipped';return;}
   if(run)run.completed[src.id]=result.status==='fulfilled'?'ok':'error';
   src.lastChecked=now;
   if(result.status==='rejected'){src.status='error';src.error=String(result.reason instanceof Error?result.reason.message:result.reason).slice(0,300);src.nextCheck=new Date(Date.now()+(sourceIssue(src.error)==='parser'||sourceIssue(src.error)==='missing'?24:1)*60*60*1000).toISOString();return;}
   const data=result.value!;const known:Record<string,string>={};src.status='ok';src.error=undefined;src.count=data.jobs.length;src.ats=data.ats;src.url=data.url;
   src.nextCheck=new Date(Date.now()+Math.max(s.settings.intervalMinutes,data.recheckMinutes??0,src.group==='startups'?STARTUP_RECHECK_MINUTES:0)*60000).toISOString();
   for(const raw of data.jobs){
    const url=canonical(raw.url),id=idFor(url),fingerprint=idFor(raw.title+raw.description);known[id]=fingerprint;
    const old=s.jobs.find(j=>j.id===id),match=matchJob(raw.title,raw.description);
    if(match.kind==='skip'&&!old)continue;
    const fresh=!!src.baseline&&!src.known[id]&&!old;
    const job={...raw,url,id,sourceId:src.id,company:src.name,firstSeen:old?.firstSeen||now,lastSeen:now,updatedAt:old&&src.known[id]===fingerprint?old.updatedAt:now,isNew:old?.isNew||fresh,viewed:old?.viewed||false,closed:false,match};
    if(old)s.jobs[s.jobs.indexOf(old)]=job;else s.jobs.push(job);
    if(fresh&&match.kind==='match'&&queueApplications&&s.settings.autoApply&&!full&&!s.applications.some(a=>a.jobId===id))enqueue(s,id);
   }
   if(data.complete){for(const job of s.jobs.filter(j=>j.sourceId===src.id))if(!known[job.id])job.closed=true;src.known=known;}else src.known={...src.known,...known};
   src.baseline=true;
  });
  if(full&&l.fullScan?.id===full.id&&full.sourceIds.every(id=>l.fullScan!.completed[id])){l.fullScan.status='completed';l.fullScan.finishedAt=now;}
 });
 } finally {await transaction(s=>{const l=laneState(s,lane);if(l.scanLeaseId===leaseId){l.scanLease=undefined;l.scanLeaseId=undefined;}});}
}
/** Scans both lanes in parallel; each lane has its own lease, so a busy lane never holds up the other. */
export async function scan(force=false):Promise<void> {const results=await Promise.allSettled(LANES.map(lane=>runScan({force,lane})));const failed=results.find(r=>r.status==='rejected');if(failed)throw failed.reason;}
export async function scanSource(sourceId:string):Promise<void> {await runScan({sourceId,queueApplications:false});}
export async function fullScanAction(action:'start'|'pause'|'resume',lane:Lane='main'):Promise<void> {
 await transaction(s=>{
  const l=laneState(s,lane);
  if(action==='start'){
   if(l.fullScan&&l.fullScan.status!=='completed')throw new Error('Обхід уже є — продовж його');
   s.settings.autoApply=false;
   // Fresh rebuild: drop stale jobs and per-source baselines, but keep jobs with applications and
   // viewed jobs, so their marks survive; a viewed job gone from its board is closed by the rescan.
   // Only this lane's sources and jobs are touched.
   const linked=new Set(s.applications.map(a=>a.jobId)),own=new Set(s.sources.filter(x=>laneOf(x)===lane).map(x=>x.id));
   s.jobs=s.jobs.filter(j=>!own.has(j.sourceId)||linked.has(j.id)||j.viewed);
   for(const src of s.sources)if(own.has(src.id)){src.known={};src.baseline=false;src.count=0;}
   const sourceIds=s.sources.filter(x=>x.enabled&&own.has(x.id)).map(x=>x.id);
   l.fullScan={id:randomUUID(),status:sourceIds.length?'running':'completed',startedAt:new Date().toISOString(),sourceIds,completed:{}};
  }else if(l.fullScan&&l.fullScan.status!=='completed')l.fullScan.status=action==='pause'?'paused':'running';
  else throw new Error('Немає активного обходу');
 });
}
export async function claim():Promise<{application:Application;job:DirectState['jobs'][number];candidate:DirectState['candidate']}|null> {
 let task:Awaited<ReturnType<typeof claim>>=null;
 await transaction(s=>{
  if(!s.settings.autoApply||fullScanRunning(s))return;
  const now=Date.now();s.workerHeartbeat=new Date(now).toISOString();
  for(const a of s.applications)if(['processing','submitting'].includes(a.status)&&now-Date.parse(a.updatedAt)>120000){a.status=a.status==='submitting'?'uncertain':'needs_input';a.message='Worker перервався. Перевір результат перед повторною дією.';}
  const today=new Date().toISOString().slice(0,10);
  if(s.applications.filter(a=>['submitted','submitting','uncertain'].includes(a.status)&&a.updatedAt.startsWith(today)).length>=s.settings.dailyLimit)return;
  if(!s.candidate.name||!s.candidate.email||!s.candidate.resumeName)return;
  const a=s.applications.find(a=>a.status==='queued');if(!a)return;
  const job=s.jobs.find(j=>j.id===a.jobId);
  if(!job||job.closed||(job.match.kind!=='match'&&a.dispatch)){a.status='cancelled';a.message='Вакансія закрита';return;}
  if(now-Date.parse(job.lastSeen)>30*60000){const source=s.sources.find(x=>x.id===job.sourceId);if(source)source.nextCheck=undefined;return;}
  a.status='processing';a.updatedAt=new Date().toISOString();task={application:{...a},job:{...job},candidate:{...s.candidate}};
 });return task;
}
export async function snapshot(){const s=await readState();return {...s,sources:s.sources.map(({known,...source})=>({...source,trackedCount:Object.keys(known).length})),jobs:s.jobs.filter(j=>j.match.kind!=='skip').sort((a,b)=>Number(!!a.viewed)-Number(!!b.viewed)||Number(b.isNew)-Number(a.isNew)||Number(b.remote==='remote')-Number(a.remote==='remote')||b.match.score-a.match.score)};}
