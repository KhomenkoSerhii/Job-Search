import { beforeEach,describe,it,expect,vi } from 'vitest';
import { createHash } from 'node:crypto';
import type { DirectState } from '../types';
const mocks=vi.hoisted(()=>({state:null as unknown as DirectState,fetch:vi.fn(),startups:[] as {id:string;name:string;ats:string;url:string}[]}));
vi.mock('../store',()=>({douSlugs:async()=>new Map([['s','example']]),startupList:async()=>mocks.startups,transaction:async(fn:(s:DirectState)=>void)=>{fn(mocks.state);return structuredClone(mocks.state);},readState:async()=>mocks.state,idFor:(x:string)=>createHash('sha256').update(x).digest('hex').slice(0,24),canonical:(x:string)=>x.replace(/\/$/,'')}));
vi.mock('../sources',()=>({fetchSource:(...args:unknown[])=>mocks.fetch(...args)}));
import { scan,scanSource,enqueue,claim,fullScanAction,snapshot } from '../monitor';
const job={title:'Frontend Engineer',url:'https://jobs.example.com/1',applyUrl:'https://jobs.example.com/1/apply',description:'Build React interfaces with TypeScript.',locations:['Remote'],remote:'remote',published:null};
beforeEach(()=>{mocks.startups=[];mocks.state={version:1,totalCatalog:1,sources:[{id:'s',name:'Example',url:'https://example.com',ats:'lever:example',enabled:true,status:'pending',known:{}}],jobs:[],applications:[],settings:{monitoring:true,autoApply:true,intervalMinutes:10,dailyLimit:10},candidate:{name:'Test Person',email:'test@example.com',resumeName:'cv.pdf',phone:'',github:'',linkedin:'',location:''}};mocks.fetch.mockReset();mocks.fetch.mockResolvedValue({jobs:[job],url:'https://example.com',ats:'lever:example',complete:true});});
describe('monitor lifecycle',()=>{
 it('baselines existing jobs without automatically applying',async()=>{await scan();expect(mocks.state.jobs[0].isNew).toBe(false);expect(mocks.state.applications).toHaveLength(0);});
 it('queues a new matching job once after baseline',async()=>{await scan();mocks.state.sources[0].nextCheck=undefined;mocks.fetch.mockResolvedValue({jobs:[job,{...job,url:'https://jobs.example.com/2'}],url:'https://example.com',ats:'lever:example',complete:true});await scan();expect(mocks.state.applications).toHaveLength(1);mocks.state.sources[0].nextCheck=undefined;await scan();expect(mocks.state.applications).toHaveLength(1);});
 it('preserves viewed marks across repeated source updates',async()=>{await scan();mocks.state.jobs[0].viewed=true;mocks.state.sources[0].nextCheck=undefined;await scan();expect(mocks.state.jobs[0].viewed).toBe(true);});
 it('does not close jobs when the source fails',async()=>{await scan();mocks.state.sources[0].nextCheck=undefined;mocks.fetch.mockRejectedValue(new Error('HTTP 503'));await scan();expect(mocks.state.jobs[0].closed).toBe(false);expect(mocks.state.sources[0].status).toBe('error');});
 it('closes jobs only on a complete successful snapshot',async()=>{await scan();mocks.state.sources[0].nextCheck=undefined;mocks.fetch.mockResolvedValue({jobs:[],complete:true,url:'https://example.com'});await scan();expect(mocks.state.jobs[0].closed).toBe(true);});
 it('rejects duplicate application requests',async()=>{await scan();enqueue(mocks.state,mocks.state.jobs[0].id);expect(()=>enqueue(mocks.state,mocks.state.jobs[0].id)).toThrow();});
 it('claims at most once and never retries an ambiguous submission',async()=>{await scan();enqueue(mocks.state,mocks.state.jobs[0].id);expect(await claim()).not.toBeNull();expect(await claim()).toBeNull();const a=mocks.state.applications[0];a.status='submitting';a.updatedAt=new Date(Date.now()-180000).toISOString();expect(await claim()).toBeNull();expect(a.status).toBe('uncertain');});
 it('will not claim without a CV',async()=>{await scan();enqueue(mocks.state,mocks.state.jobs[0].id);mocks.state.candidate.resumeName='';expect(await claim()).toBeNull();});
});

describe('targeted source checks',()=>{
 it('checks only the requested enabled source despite schedule and a paused monitor',async()=>{
  mocks.state.settings.monitoring=false;
  mocks.state.sources=[...Array.from({length:4},(_,i)=>({...mocks.state.sources[0],id:`other-${i}`,nextCheck:new Date(Date.now()+86400000).toISOString(),known:{}})),{...mocks.state.sources[0],id:'target',nextCheck:new Date(Date.now()+86400000).toISOString(),known:{}}];
  await scanSource('target');
  expect(mocks.fetch).toHaveBeenCalledTimes(1);expect(mocks.fetch).toHaveBeenCalledWith(expect.objectContaining({id:'target'}));
 });
 it('rejects invalid or disabled source IDs without fetching',async()=>{
  await expect(scanSource('missing')).rejects.toThrow('Джерело не знайдено');
  mocks.state.sources[0].enabled=false;
  await expect(scanSource('s')).rejects.toThrow('Джерело призупинено');
  await expect(scanSource(null as unknown as string)).rejects.toThrow('Невалідне джерело');
  expect(mocks.fetch).not.toHaveBeenCalled();
 });
 it('reports a held scan lease instead of accepting a manual request',async()=>{
  mocks.state.scanLease=Date.now()+60000;mocks.state.scanLeaseId='another-scan';
  await expect(scanSource('s')).rejects.toThrow('Перевірка вже триває');
  expect(mocks.fetch).not.toHaveBeenCalled();
 });
 it('keeps full-scan progress and auto-apply untouched',async()=>{
  await scan();
  mocks.state.fullScan={id:'full',status:'running',startedAt:new Date().toISOString(),sourceIds:['s'],completed:{}};
  mocks.state.settings.autoApply=true;mocks.state.sources[0].nextCheck=new Date(Date.now()+86400000).toISOString();
  mocks.fetch.mockResolvedValue({jobs:[job,{...job,url:'https://jobs.example.com/manual'}],url:'https://example.com',ats:'lever:example',complete:true});
  const lastScan=mocks.state.lastScan;
  await scanSource('s');
  expect(mocks.state.fullScan).toEqual({id:'full',status:'running',startedAt:expect.any(String),sourceIds:['s'],completed:{}});
  expect(mocks.state.applications).toHaveLength(0);expect(mocks.state.lastScan).toBe(lastScan);expect(mocks.state.settings.monitoring).toBe(true);
 });
});

describe('full catalog scan',()=>{
 it('scans ten sources regardless of their regular schedule and saves progress',async()=>{
  mocks.state.sources=Array.from({length:12},(_,i)=>({...mocks.state.sources[0],id:'s'+i,nextCheck:new Date(Date.now()+86400000).toISOString(),known:{}}));
  await fullScanAction('start');await scan();expect(mocks.fetch).toHaveBeenCalledTimes(10);expect(Object.keys(mocks.state.fullScan!.completed)).toHaveLength(10);expect(mocks.state.fullScan!.status).toBe('running');expect(mocks.state.settings.autoApply).toBe(false);
  await scan();expect(Object.keys(mocks.state.fullScan!.completed)).toHaveLength(12);expect(mocks.state.fullScan!.status).toBe('completed');expect(mocks.state.applications).toHaveLength(0);
 });
 it('pauses without discarding the queue and resumes it',async()=>{
  mocks.state.settings.monitoring=false;await fullScanAction('start');await fullScanAction('pause');await scan();expect(mocks.fetch).not.toHaveBeenCalled();await fullScanAction('resume');await scan();expect(mocks.state.fullScan!.status).toBe('completed');
 });
 it('records source errors as completed attempts and still completes',async()=>{await fullScanAction('start');mocks.fetch.mockRejectedValue(new Error('Needs parser'));await scan();expect(mocks.state.fullScan!.completed.s).toBe('error');expect(mocks.state.fullScan!.status).toBe('completed');});
 it('clears stale jobs and baselines on start but keeps jobs with applications',async()=>{
  await scan();const kept=mocks.state.jobs[0];
  mocks.state.jobs.push({...kept,id:'stale',url:'https://jobs.example.com/stale'});
  mocks.state.applications=[{...(mocks.state.applications[0]??{}),id:'a',jobId:kept.id,status:'cancelled'} as never];
  await fullScanAction('start');
  expect(mocks.state.jobs.map(j=>j.id)).toEqual([kept.id]);
  expect(mocks.state.sources[0].known).toEqual({});expect(mocks.state.sources[0].baseline).toBe(false);
 });
 it('does not allow replacing unfinished progress',async()=>{await fullScanAction('start');await expect(fullScanAction('start')).rejects.toThrow();});
 it('never processes queued applications while autoapply is paused',async()=>{await scan();enqueue(mocks.state,mocks.state.jobs[0].id);mocks.state.settings.autoApply=false;expect(await claim()).toBeNull();});
});

it('puts viewed jobs last and restores unchecked jobs to normal ordering',async()=>{
 await scan();const job=mocks.state.jobs[0];mocks.state.jobs.push({...job,id:'second',url:'https://jobs.example.com/second',viewed:false,isNew:false});
 job.viewed=true;job.isNew=true;expect((await snapshot()).jobs.map(j=>j.id)).toEqual(['second',job.id]);
 job.viewed=false;expect((await snapshot()).jobs[0].id).toBe(job.id);
});

describe('DOU fallback scheduling',()=>{
 it('backfills the DOU slug of existing sources once',async()=>{
  mocks.state.sources.push({...mocks.state.sources[0],id:'other',known:{}});
  await scan();
  expect(mocks.state.sources.map(s=>s.dou)).toEqual(['example','']);
 });
 it('waits for the longer recheck interval a source asks for',async()=>{
  mocks.fetch.mockResolvedValue({jobs:[job],url:'https://example.com',complete:true,recheckMinutes:360});
  const start=Date.now();await scan();
  expect(Date.parse(mocks.state.sources[0].nextCheck!)-start).toBeGreaterThanOrEqual(360*60000);
 });
});

describe('continuous monitoring priorities',()=>{
 it('checks working HTML sources even behind a backlog of failing ATS boards',async()=>{
  const seed=mocks.state.sources[0];
  mocks.state.sources=[...Array.from({length:30},(_,i)=>({...seed,id:`broken-${i}`,status:'error' as const})),...Array.from({length:9},(_,i)=>({...seed,id:`working-${i}`,ats:undefined,baseline:true,status:'ok' as const,nextCheck:new Date(Date.now()-60000+i*100).toISOString()}))];
  await scan();
  const ids=mocks.fetch.mock.calls.map(call=>call[0].id);
  expect(ids.filter(id=>id.startsWith('working-'))).toHaveLength(8);
  expect(ids).toContain('working-0');expect(ids).not.toContain('working-8');
  expect(ids.filter(id=>id.startsWith('broken-'))).toHaveLength(2);
 });
 it('backs off missing parsers for a day instead of retrying every hour',async()=>{
  mocks.fetch.mockRejectedValue(new Error('Потрібен окремий парсер: ATS / JobPosting не знайдено'));
  const start=Date.now();await scan();
  expect(Date.parse(mocks.state.sources[0].nextCheck!)-start).toBeGreaterThanOrEqual(86400000);
  expect(mocks.state.sources[0].baseline).toBeUndefined();
 });
});

describe('startup sources',()=>{
 const st={id:'st1',name:'Acme',ats:'ashby:acme',url:'https://jobs.ashbyhq.com/acme'};
 it('adds them once, keeps existing sources and tags a pre-existing id',async()=>{
  mocks.startups=[st,{...st,id:'s',name:'Dup',ats:'lever:example'}];
  mocks.state.sources[0].ats=undefined;
  await scan();await scan();
  expect(mocks.state.sources.map(x=>x.id)).toEqual(['s','st1']);
  expect(mocks.state.sources[0]).toMatchObject({group:'startups',ats:'lever:example',name:'Example'});
  expect(mocks.state.sources[1]).toMatchObject({name:'Acme',group:'startups',enabled:true});
 });
 it('adds nothing without a startups file',async()=>{await scan();expect(mocks.state.sources).toHaveLength(1);expect(mocks.state.sources[0].group).toBeUndefined();});
 it('rechecks startup sources no sooner than 60 minutes',async()=>{
  mocks.state.sources[0].group='startups';
  const start=Date.now();await scan();
  expect(Date.parse(mocks.state.sources[0].nextCheck!)-start).toBeGreaterThanOrEqual(3600000);
 });
});
describe('independent scan lanes',()=>{
 const startupJob={...job,url:'https://jobs.startup.com/1'};
 beforeEach(()=>{
  mocks.state.sources.push({id:'st',name:'Startup',url:'https://startup.com',ats:'ashby:startup',enabled:true,status:'pending',known:{},group:'startups'});
  mocks.fetch.mockImplementation(async(src:{id:string})=>src.id==='st'?{jobs:[startupJob],url:'https://startup.com',ats:'ashby:startup',complete:true}:{jobs:[job],url:'https://example.com',ats:'lever:example',complete:true});
 });
 it('a main full scan keeps startup jobs and baselines and does not queue startups',async()=>{
  await scan();expect(mocks.state.jobs.map(j=>j.sourceId).sort()).toEqual(['s','st']);
  await fullScanAction('start');
  expect(mocks.state.jobs.map(j=>j.sourceId)).toEqual(['st']);
  expect(mocks.state.fullScan!.sourceIds).toEqual(['s']);
  expect(mocks.state.sources.find(x=>x.id==='st')!.baseline).toBe(true);
 });
 it('scans the startups lane while the main lease is held',async()=>{
  mocks.state.scanLease=Date.now()+60000;mocks.state.scanLeaseId='other';
  await scan();
  expect(mocks.fetch).toHaveBeenCalledTimes(1);expect(mocks.state.jobs.map(j=>j.sourceId)).toEqual(['st']);
  expect(mocks.state.scanLeaseId).toBe('other');expect(mocks.state.startupsScan!.scanLease).toBeUndefined();
 });
 it('runs and completes each lane full scan on its own',async()=>{
  mocks.state.settings.monitoring=false;
  await fullScanAction('start','startups');
  expect(mocks.state.fullScan).toBeUndefined();expect(mocks.state.startupsScan!.fullScan!.sourceIds).toEqual(['st']);
  await scan();
  expect(mocks.fetch).toHaveBeenCalledTimes(1);expect(mocks.state.startupsScan!.fullScan!.status).toBe('completed');
  await fullScanAction('pause','startups').catch(()=>{});
  await fullScanAction('start');await fullScanAction('pause');await scan();
  expect(mocks.fetch).toHaveBeenCalledTimes(1);expect(mocks.state.fullScan!.status).toBe('paused');
 });
 it('blocks applications while either lane runs a full scan',async()=>{
  await scan();enqueue(mocks.state,mocks.state.jobs.find(j=>j.sourceId==='s')!.id);
  mocks.state.startupsScan={fullScan:{id:'f',status:'running',startedAt:new Date().toISOString(),sourceIds:['st'],completed:{}}};
  expect(await claim()).toBeNull();
 });
 it('moves startups out of an existing main full scan and makes pending ones due',async()=>{
  mocks.state.settings.monitoring=false;
  const st=mocks.state.sources.find(x=>x.id==='st')!;st.nextCheck=new Date(Date.now()+3600000).toISOString();
  mocks.state.fullScan={id:'full',status:'running',startedAt:new Date().toISOString(),sourceIds:['s','st'],completed:{s:'ok'}};
  await scan();
  expect(mocks.state.fullScan.sourceIds).toEqual(['s']);expect(mocks.state.fullScan.status).toBe('completed');
  expect(mocks.fetch).not.toHaveBeenCalled();expect(st.nextCheck).toBeUndefined();
 });
});
describe('viewed marks across a full scan',()=>{
 it('keeps viewed jobs and their mark after the rescan',async()=>{
  await scan();mocks.state.jobs[0].viewed=true;
  await fullScanAction('start');expect(mocks.state.jobs).toHaveLength(1);
  await scan();expect(mocks.state.jobs).toHaveLength(1);expect(mocks.state.jobs[0].viewed).toBe(true);expect(mocks.state.jobs[0].closed).toBe(false);
 });
 it('closes a viewed job that is gone from its board',async()=>{
  await scan();mocks.state.jobs[0].viewed=true;
  await fullScanAction('start');mocks.fetch.mockResolvedValue({jobs:[],url:'https://example.com',ats:'lever:example',complete:true});
  await scan();expect(mocks.state.jobs[0].closed).toBe(true);
 });
});
