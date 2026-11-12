import { NextResponse } from 'next/server';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { openSync, closeSync } from 'node:fs';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import path from 'node:path';
import { DATA_DIR, readState, transaction, startupCount } from '@/lib/direct/store';
import { refreshStatus } from '@/lib/direct/startups-refresh';
import { scan, scanSource, snapshot, enqueue, claim, fullScanAction, fullScanRunning } from '@/lib/direct/monitor';
import type { ApplicationStatus } from '@/lib/direct/types';
export const runtime='nodejs';
export const maxDuration=240;
const equal=(a:string,b:string)=>a.length===b.length&&timingSafeEqual(Buffer.from(a),Buffer.from(b));
async function access(request:Request,write=false):Promise<{token:string;worker:boolean}> {
 if(process.env.VERCEL)throw new Error('Цей персональний worker працює в локальному застосунку');
 const url=new URL(request.url);
 if(!['localhost','127.0.0.1','[::1]'].includes(url.hostname))throw new Error('Прямі заявки доступні лише в локальному застосунку');
 const origin=request.headers.get('origin');if(origin&&origin!==url.origin)throw new Error('Недозволене походження запиту');
 await mkdir(DATA_DIR,{recursive:true,mode:0o700});let token:string;
 try{token=(await readFile(path.join(DATA_DIR,'access.key'),'utf8')).trim();}catch(e){if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;token=randomBytes(32).toString('hex');try{await writeFile(path.join(DATA_DIR,'access.key'),token,{flag:'wx',mode:0o600});}catch{token=(await readFile(path.join(DATA_DIR,'access.key'),'utf8')).trim();}}
 const worker=equal(request.headers.get('x-direct-token')||'',token);
 const cookie=request.headers.get('cookie')?.match(/(?:^|;\s*)direct_access=([^;]+)/)?.[1]||'';
 if(write&&!worker&&!equal(cookie,token))throw new Error('Онови вкладку для доступу');
 return {token,worker};
}
function launchMonitor(request:Request,full=false){
 const log=openSync(path.join(DATA_DIR,'worker.log'),'a',0o600);
 try{const child=spawn(process.execPath,[path.join(process.cwd(),'scripts/direct-worker.mjs'),'--scan-only',...(full?['--full-scan']:[])],{cwd:process.cwd(),detached:true,stdio:['ignore',log,log],env:{...process.env,DIRECT_APP_URL:new URL(request.url).origin,DIRECT_DATA_DIR:DATA_DIR}});child.on('error',()=>{});child.unref();}finally{closeSync(log);}
}
function launchStartupsRefresh(){
 const finish=(status:'done'|'error',error?:string)=>void (async()=>{const count=status==='done'?await startupCount().catch(()=>0):undefined;await transaction(s=>{s.startupsRefresh={...s.startupsRefresh,status,startedAt:s.startupsRefresh?.startedAt||new Date().toISOString(),finishedAt:new Date().toISOString(),error,count};});})().catch(()=>{});
 let log:number|undefined;
 try{log=openSync(path.join(DATA_DIR,'startups.log'),'a',0o600);const child=spawn(process.execPath,[path.join(process.cwd(),'research/startups/collect.mjs')],{cwd:process.cwd(),stdio:['ignore',log,log]});let done=false;const end=(status:'done'|'error',error?:string)=>{if(!done){done=true;finish(status,error);}};child.on('error',e=>end('error',e.message));child.on('exit',code=>end(code===0?'done':'error',code===0?undefined:`Код виходу ${code}`));}
 catch(e){finish('error',e instanceof Error?e.message:String(e));}finally{if(log!==undefined)closeSync(log);}
}
const error=(e:unknown)=>NextResponse.json({error:e instanceof Error?e.message:String(e)},{status:400});
export async function GET(request:Request){try{
 const {token}=await access(request);const action=new URL(request.url).searchParams.get('action');
 if(action==='status'){const s=await readState();return NextResponse.json({settings:s.settings,fullScan:{status:fullScanRunning(s)?'running':s.fullScan?.status}},{headers:{'Cache-Control':'no-store'}});}
 if(action==='resume'){await access(request,true);return new Response(await readFile(path.join(DATA_DIR,'resume.pdf')),{headers:{'Content-Type':'application/pdf','Cache-Control':'no-store'}});}
 const response=NextResponse.json(await snapshot());response.cookies.set('direct_access',token,{httpOnly:true,sameSite:'strict',path:'/api/direct',maxAge:86400});response.headers.set('Cache-Control','no-store');return response;
 }catch(e){return error(e);}}
export async function POST(request:Request){try{
 const {worker}=await access(request,true);
 if(Number(request.headers.get('content-length'))>6_000_000)throw new Error('Запит завеликий');
 if(request.headers.get('content-type')?.startsWith('multipart/form-data')){
  const form=await request.formData(),file=form.get('resume');if(!(file instanceof File)||file.size>5_000_000)throw new Error('Потрібен PDF до 5 MB');
  const buffer=Buffer.from(await file.arrayBuffer());if(buffer.subarray(0,5).toString()!=='%PDF-')throw new Error('Файл має бути PDF');
  await writeFile(path.join(DATA_DIR,'resume.pdf'),buffer,{mode:0o600});await transaction(s=>{s.candidate.resumeName=file.name.replace(/[\r\n]/g,'').slice(0,150);});return NextResponse.json({ok:true});
 }
 const body=await request.json();
 switch(body.action){
  case 'worker_start':{
   let start=false;await transaction(s=>{if(!s.workerHeartbeat||Date.now()-Date.parse(s.workerHeartbeat)>300000){s.workerHeartbeat=new Date().toISOString();start=true;}s.settings.monitoring=true;});
   if(start){const log=openSync(path.join(DATA_DIR,'worker.log'),'a',0o600);try{const child=spawn(process.execPath,[path.join(process.cwd(),'scripts/direct-worker.mjs'),'--scan-only'],{cwd:process.cwd(),detached:true,stdio:['ignore',log,log],env:{...process.env,DIRECT_APP_URL:new URL(request.url).origin,DIRECT_DATA_DIR:DATA_DIR}});child.on('error',()=>{});child.unref();}finally{closeSync(log);}}break;
  }
  case 'full_start':case 'full_pause':case 'full_resume':await fullScanAction(body.action==='full_start'?'start':body.action==='full_pause'?'pause':'resume',body.lane==='startups'?'startups':'main');if(body.action!=='full_pause'){const s=await readState();if(!s.workerHeartbeat||Date.now()-Date.parse(s.workerHeartbeat)>300000)launchMonitor(request,true);}break;
  case 'startups_refresh':{
   await transaction(s=>{if(refreshStatus(s.startupsRefresh)==='running')throw new Error('Оновлення списку стартапів уже триває');s.startupsRefresh={status:'running',startedAt:new Date().toISOString()};});
   launchStartupsRefresh();break;
  }
  case 'scan':await scan(true);break;
  case 'scan_source':if(typeof body.id!=='string')throw new Error('Невалідне джерело');await scanSource(body.id);break;
  case 'tick':if(!worker)throw new Error('Лише worker');await transaction(s=>{s.workerHeartbeat=new Date().toISOString();s.workerMode=body.scanOnly?'scan-only':'applications';});await scan();break;
  case 'claim':if(!worker)throw new Error('Лише worker');return NextResponse.json(await claim());
  case 'settings':await transaction(s=>{
    for(const key of ['monitoring','autoApply'] as const)if(typeof body[key]==='boolean')s.settings[key]=body[key];
    if(Number.isInteger(body.intervalMinutes)&&body.intervalMinutes>=5&&body.intervalMinutes<=1440)s.settings.intervalMinutes=body.intervalMinutes;
    if(Number.isInteger(body.dailyLimit)&&body.dailyLimit>=1&&body.dailyLimit<=100)s.settings.dailyLimit=body.dailyLimit;
  });break;
  case 'viewed':await transaction(s=>{const job=s.jobs.find(j=>j.id===body.jobId);if(!job)throw new Error('Вакансію не знайдено');if(typeof body.viewed!=='boolean')throw new Error('Невалідна позначка');job.viewed=body.viewed;if(body.viewed)job.isNew=false;});break;
  case 'candidate':await transaction(s=>{for(const k of ['name','email','phone','linkedin','github','location'] as const)if(typeof body[k]==='string')s.candidate[k]=body[k].trim().slice(0,300);});break;
  case 'source':await transaction(s=>{const source=s.sources.find(x=>x.id===body.id);if(!source)throw new Error('Джерело не знайдено');if(typeof body.enabled==='boolean')source.enabled=body.enabled;source.nextCheck=undefined;});break;
  case 'prepare':case 'apply':await transaction(s=>{
    const existing=s.applications.find(a=>a.jobId===body.jobId);
    if(existing){if(!['ready','needs_input','cancelled'].includes(existing.status))throw new Error('Заявка вже обробляється або надіслана');existing.status='queued';existing.dispatch=body.action==='apply';existing.updatedAt=new Date().toISOString();}
    else enqueue(s,body.jobId,body.action==='apply');
  });break;
  case 'cancel':await transaction(s=>{const a=s.applications.find(x=>x.id===body.id);if(!a||!['queued','ready','needs_input'].includes(a.status))throw new Error('Неможливо скасувати на цьому етапі');a.status='cancelled';a.updatedAt=new Date().toISOString();});break;
  case 'answers':await transaction(s=>{const a=s.applications.find(x=>x.id===body.id);if(!a||a.status!=='needs_input')throw new Error('Заявка не очікує відповіді');if(typeof body.answers!=='object'||body.answers===null)throw new Error('Невалідні відповіді');for(const [k,v] of Object.entries(body.answers))if(typeof v==='string' && k.length<=300 && !['__proto__','constructor','prototype'].includes(k))a.answers[k]=v.slice(0,3000);});break;
  case 'result':{
   if(!worker)throw new Error('Лише worker');
   const transitions:Partial<Record<ApplicationStatus,ApplicationStatus[]>>={processing:['ready','needs_input','submitting','cancelled'],submitting:['submitted','uncertain','needs_input']};
   await transaction(s=>{const a=s.applications.find(x=>x.id===body.id);if(!a||!transitions[a.status]?.includes(body.status))throw new Error('Невалідний перехід стану заявки');a.status=body.status;a.message=String(body.message||'').slice(0,1000);a.updatedAt=new Date().toISOString();if(Array.isArray(body.fields))a.fields=body.fields.filter((x:unknown)=>typeof x==='string').slice(0,30);if(typeof body.proof==='string')a.proof=body.proof.slice(0,500);});break;
  }
  default:throw new Error('Невідома дія');
 }
 return NextResponse.json({ok:true});
 }catch(e){return error(e);}}
