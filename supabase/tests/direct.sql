create or replace function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin if not coalesce(ok,false) then raise exception 'FAILED: %', label; end if; end $$;

-- seed
insert into direct_sources(id,name,url,ats,enabled,status,grp,known) values
 ('s1','Example','https://example.com','lever:example',true,'pending',null,'{}'),
 ('s2','Startup','https://jobs.ashbyhq.com/st','ashby:st',true,'pending','startups','{}');

-- settings singleton and lanes exist after migration
select pg_temp.check((select count(*) from direct_settings)=1,'settings singleton');
select pg_temp.check((select count(*) from direct_lanes)=2,'two lanes');
select pg_temp.check((select (settings->>'intervalMinutes')::int from direct_settings)=30,'default interval 30');

-- revision bumps on writes
do $$ declare r0 bigint; begin
 r0 := direct_revision();
 update direct_sources set name='Example Co' where id='s1';
 perform pg_temp.check(direct_revision()>r0,'revision bump on update');
end $$;

-- lease: first claim wins, second loses, own re-claim ok, release frees it
select pg_temp.check(direct_claim_lease('main','00000000-0000-0000-0000-000000000001',150),'claim 1');
select pg_temp.check(not direct_claim_lease('main','00000000-0000-0000-0000-000000000002',150),'claim 2 blocked');
select pg_temp.check(direct_claim_lease('main','00000000-0000-0000-0000-000000000001',150),'own reclaim');
select direct_release_lease('main','00000000-0000-0000-0000-000000000001');
select pg_temp.check(direct_claim_lease('main','00000000-0000-0000-0000-000000000002',150),'claim after release');
select direct_release_lease('main','00000000-0000-0000-0000-000000000002');

-- apply result: upsert job, set source fields, queue application
select direct_apply_source_result('{
 "source":{"id":"s1","status":"ok","error":null,"lastChecked":"2026-11-12T10:00:00Z","nextCheck":"2026-11-12T10:30:00Z","count":1,"ats":"lever:example","url":"https://example.com","baseline":true,"known":{"j1":"fp1"},"fullScan":null},
 "upsert":[{"id":"j1","sourceId":"s1","company":"Example","title":"Frontend","url":"https://example.com/j1","applyUrl":"https://example.com/j1/apply","description":"React","locations":["Remote"],"remote":"remote","published":null,"firstSeen":"2026-11-12T10:00:00Z","lastSeen":"2026-11-12T10:00:00Z","updatedAt":"2026-11-12T10:00:00Z","isNew":true,"closed":false,"viewed":false,"match":{"kind":"match","score":9,"technologies":[],"evidence":[],"reason":""}},{"id":"jf","sourceId":"s1","company":"Example","title":"Dev","url":"https://example.com/jf","description":"casino","locations":[],"remote":"remote","published":null,"firstSeen":"2026-11-12T10:00:00Z","lastSeen":"2026-11-12T10:00:00Z","updatedAt":"2026-11-12T10:00:00Z","isNew":false,"closed":false,"viewed":false,"match":{"kind":"review","score":1,"technologies":[],"evidence":[],"reason":""},"flags":[{"kind":"gambling","evidence":"casino"}]}],
 "close":[],
 "queue":["j1"],
 "lane":"main",
 "lastScan":"2026-11-12T10:00:00Z"
}'::jsonb);
select pg_temp.check((select match_kind from direct_jobs where id='j1')='match','job upserted with match_kind');
select pg_temp.check((select flags from direct_jobs where id='jf')='[{"kind":"gambling","evidence":"casino"}]'::jsonb,'flags stored');
select pg_temp.check((select flags from direct_jobs where id='j1')='[]'::jsonb,'missing flags default to empty array');
select pg_temp.check((select status from direct_sources where id='s1')='ok','source updated');
select pg_temp.check((select count(*) from direct_applications where job_id='j1' and status='queued')=1,'application queued');
-- queue is idempotent
select direct_apply_source_result('{"source":{"id":"s1","status":"ok","error":null,"lastChecked":"2026-11-12T10:10:00Z","nextCheck":"2026-11-12T10:40:00Z","count":1,"ats":"lever:example","url":"https://example.com","baseline":true,"known":{"j1":"fp1"},"fullScan":null},"upsert":[],"close":["j1"],"queue":["j1"],"lane":"main","lastScan":null}'::jsonb);
select pg_temp.check((select count(*) from direct_applications where job_id='j1')=1,'no duplicate application');
select pg_temp.check((select closed from direct_jobs where id='j1'),'job closed');

-- full scan start: autoApply off, lane jobs without applications and not viewed deleted, baselines reset, sources pending
update direct_settings set settings = settings || '{"autoApply":true}';
insert into direct_jobs(id,source_id,company,title,url,apply_url,description,locations,remote,first_seen,last_seen,updated_at,is_new,closed,viewed,match,match_kind)
 values ('j2','s1','Example','Old','https://example.com/j2','','', '{}','unknown',now(),now(),now(),false,false,false,'{"kind":"review","score":1}','review'),
        ('j3','s1','Example','Seen','https://example.com/j3','','', '{}','unknown',now(),now(),now(),false,false,true,'{"kind":"review","score":1}','review'),
        ('j4','s2','Startup','Keep','https://jobs.ashbyhq.com/st/j4','','', '{}','unknown',now(),now(),now(),false,false,false,'{"kind":"review","score":1}','review');
select direct_full_scan('main','start');
select pg_temp.check((select (settings->>'autoApply')::boolean from direct_settings)=false,'autoApply off');
select pg_temp.check(not exists(select 1 from direct_jobs where id='j2'),'stale main job deleted');
select pg_temp.check(exists(select 1 from direct_jobs where id='j1'),'job with application kept');
select pg_temp.check(exists(select 1 from direct_jobs where id='j3'),'viewed job kept');
select pg_temp.check(exists(select 1 from direct_jobs where id='j4'),'startup job untouched');
select pg_temp.check((select full_scan from direct_sources where id='s1')='pending' and (select known from direct_sources where id='s1')='{}'::jsonb and not (select baseline from direct_sources where id='s1'),'main source reset');
select pg_temp.check((select tracked_count from direct_sources_view where id='s1')=0,'tracked count');
select pg_temp.check((select full_scan from direct_sources where id='s2') is null,'startup source untouched');
select pg_temp.check((select full_scan->>'status' from direct_lanes where lane='main')='running','lane running');
do $$ begin perform direct_full_scan('main','start'); raise exception 'should have failed'; exception when others then
 if sqlerrm<>'Обхід уже є — продовж його' then raise exception 'wrong message: %', sqlerrm; end if; end $$;
select direct_full_scan('main','pause');
select pg_temp.check((select full_scan->>'status' from direct_lanes where lane='main')='paused','paused');
select direct_full_scan('main','resume');
-- completing the last pending source finishes the scan
select direct_apply_source_result('{"source":{"id":"s1","status":"ok","error":null,"lastChecked":"2026-11-12T11:00:00Z","nextCheck":"2026-11-12T11:30:00Z","count":0,"ats":"lever:example","url":"https://example.com","baseline":true,"known":{},"fullScan":"ok"},"upsert":[],"close":[],"queue":[],"lane":"main","lastScan":"2026-11-12T11:00:00Z"}'::jsonb);
select pg_temp.check((select full_scan->>'status' from direct_lanes where lane='main')='completed','scan completed');
select pg_temp.check((select full_scan->>'finishedAt' from direct_lanes where lane='main') is not null,'finishedAt set');

-- claim application: blocked without autoApply / CV, then claims once
select pg_temp.check(direct_claim_application() is null,'no claim while autoApply off');
update direct_settings set settings = settings || '{"autoApply":true}', candidate='{"name":"A","email":"a@b.c","phone":"","linkedin":"","github":"","location":""}', resume_name='cv.pdf';
update direct_jobs set closed=false, last_seen=now(), match_kind='match' where id='j1';
update direct_applications set status='queued' where job_id='j1';
select pg_temp.check((direct_claim_application()->'application'->>'status')='processing','claimed');
select pg_temp.check(direct_claim_application() is null,'claims once');

-- tick log keeps last 300
select direct_log_tick(jsonb_build_object('lane','main','checked',1,'errors',0,'newJobs',0,'durationMs',10,'note','')) from generate_series(1,305);
select pg_temp.check((select count(*) from direct_tick_log)=300,'tick log trimmed');

-- RLS: anon sees nothing
set role anon;
do $$ begin perform 1 from direct_jobs; raise exception 'anon read allowed'; exception when insufficient_privilege then null; end $$;
reset role;

-- ===== review fixes =====
-- security model
select pg_temp.check((select count(*) from pg_class where relname in ('direct_sources','direct_jobs','direct_applications','direct_settings','direct_lanes','direct_tick_log') and relrowsecurity)=6,'rls on all 6 tables');
select pg_temp.check(not has_table_privilege('anon','direct_jobs','select') and not has_table_privilege('authenticated','direct_jobs','select'),'no table grants');
do $$ declare f text; r text; begin
 foreach f in array array['direct_claim_lease(text,uuid,int)','direct_release_lease(text,uuid)','direct_apply_source_result(jsonb)','direct_full_scan(text,text)','direct_claim_application()','direct_log_tick(jsonb)','direct_revision()'] loop
  perform pg_temp.check(not has_function_privilege('anon',f,'execute'),'anon no exec '||f);
  perform pg_temp.check(not has_function_privilege('authenticated',f,'execute'),'authenticated no exec '||f);
  perform pg_temp.check(not has_function_privilege('public',f,'execute'),'public no exec '||f);
  perform pg_temp.check(has_function_privilege('service_role',f,'execute'),'service_role exec '||f);
  perform pg_temp.check((select bool_or(c like 'search_path=public%') from unnest((select proconfig from pg_proc where oid=f::regprocedure)) c),'search_path set '||f);
  perform pg_temp.check((select prosecdef from pg_proc where oid=f::regprocedure),'security definer '||f);
 end loop; end $$;
set role anon;
do $$ begin perform direct_claim_application(); raise exception 'anon exec allowed'; exception when insufficient_privilege then null; end $$;
reset role;

-- revision bumps on insert and delete
do $$ declare r0 bigint; r1 bigint; begin
 r0 := direct_revision();
 insert into direct_sources(id,name,url) values ('sx','X','https://x');
 r1 := direct_revision(); perform pg_temp.check(r1>r0,'revision bump on insert');
 delete from direct_sources where id='sx';
 perform pg_temp.check(direct_revision()>r1,'revision bump on delete');
 -- no-op writes do not bump
 r0 := direct_revision();
 update direct_sources set name=name where id='s1';
 delete from direct_sources where id='nope';
 perform pg_temp.check(direct_revision()=r0,'no-op write does not bump');
 -- failed lease claim, successful claim/release and heartbeat-only writes do not bump
 perform direct_claim_lease('main','00000000-0000-0000-0000-0000000000a1',150);
 perform pg_temp.check(not direct_claim_lease('main','00000000-0000-0000-0000-0000000000a2',150),'rev: claim blocked');
 perform direct_release_lease('main','00000000-0000-0000-0000-0000000000a1');
 update direct_settings set worker_heartbeat=now(), worker_mode='scan-only', last_scan=now();
 perform pg_temp.check(direct_revision()=r0,'lease and heartbeat writes do not bump');
 -- real changes to those tables do
 update direct_settings set resume_name='rev.pdf';
 perform pg_temp.check(direct_revision()>r0,'settings change bumps');
 r0 := direct_revision();
 update direct_lanes set full_scan='{"id":"rv","status":"paused"}' where lane='main';
 perform pg_temp.check(direct_revision()>r0,'lane full_scan change bumps');
 update direct_lanes set full_scan=null where lane='main';
 update direct_settings set resume_name='cv.pdf';
end $$;

-- lease expiry takeover
select pg_temp.check(direct_claim_lease('startups','00000000-0000-0000-0000-000000000001',150),'lease A');
update direct_lanes set lease_until = now() - interval '1 second' where lane='startups';
select pg_temp.check(direct_claim_lease('startups','00000000-0000-0000-0000-000000000002',150),'expired lease taken over');
select pg_temp.check(not direct_claim_lease('startups','00000000-0000-0000-0000-000000000001',150),'old holder blocked');
select direct_release_lease('startups','00000000-0000-0000-0000-000000000002');

-- pause/resume without active scan, exact messages
do $$ begin perform direct_full_scan('startups','pause'); raise exception 'should have failed'; exception when others then
 if sqlerrm<>'Немає активного обходу' then raise exception 'wrong pause msg: %', sqlerrm; end if; end $$;
do $$ begin perform direct_full_scan('main','resume'); raise exception 'should have failed'; exception when others then
 if sqlerrm<>'Немає активного обходу' then raise exception 'wrong resume msg: %', sqlerrm; end if; end $$;

-- start with zero enabled sources completes immediately (startups lane has none pending: s2 enabled though)
update direct_sources set enabled=false where id='s2';
select direct_full_scan('startups','start');
select pg_temp.check((select full_scan->>'status' from direct_lanes where lane='startups')='completed','zero enabled sources -> completed');
select pg_temp.check((select full_scan from direct_sources where id='s2') is null,'disabled source not pending');
update direct_sources set enabled=true where id='s2';

-- lane isolation: pending startups source does not block main completion, and vice versa
update direct_settings set settings = settings || '{"autoApply":false}';
update direct_lanes set full_scan = '{"id":"x","status":"running"}' where lane='main';
update direct_sources set full_scan='pending' where id='s2';
update direct_sources set full_scan=null where id='s1';
select direct_apply_source_result('{"source":{"id":"s1","status":"ok","error":null,"lastChecked":"2026-11-12T12:00:00Z","nextCheck":"2026-11-12T12:30:00Z","count":0,"ats":"lever:example","url":"https://example.com","baseline":true,"known":{},"fullScan":"ok"},"upsert":[],"close":[],"queue":[],"lane":"main","lastScan":null}'::jsonb);
select pg_temp.check((select full_scan->>'status' from direct_lanes where lane='main')='completed','main completes despite pending startups');
update direct_lanes set full_scan = '{"id":"y","status":"running"}' where lane='startups';
update direct_sources set full_scan='pending' where id='s1';
update direct_sources set full_scan='ok' where id='s2';
select direct_apply_source_result('{"source":{"id":"s2","status":"ok","error":null,"lastChecked":"2026-11-12T12:00:00Z","nextCheck":"2026-11-12T12:30:00Z","count":0,"ats":"ashby:st","url":"https://jobs.ashbyhq.com/st","baseline":true,"known":{},"fullScan":"ok"},"upsert":[],"close":[],"queue":[],"lane":"startups","lastScan":null}'::jsonb);
select pg_temp.check((select full_scan->>'status' from direct_lanes where lane='startups')='completed','startups completes despite pending main');
-- progress view
update direct_sources set full_scan='ok' where id='s1';
update direct_sources set full_scan='pending' where id='s2';
select pg_temp.check((select (total,pending,ok,error,skipped)=(1,0,1,0,0) from direct_full_scan_progress where lane='main'),'progress main counts');
select pg_temp.check((select (total,pending,ok,error,skipped)=(1,1,0,0,0) from direct_full_scan_progress where lane='startups'),'progress startups counts');
do $$ begin set local role anon; perform * from direct_full_scan_progress; raise exception 'anon should not select'; exception when insufficient_privilege then null; end $$;
update direct_sources set full_scan=null;

-- resume with nothing pending completes (fix 4)
update direct_lanes set full_scan = '{"id":"z","status":"paused"}' where lane='main';
select direct_full_scan('main','resume');
select pg_temp.check((select full_scan->>'status' from direct_lanes where lane='main')='completed' and (select full_scan->>'finishedAt' from direct_lanes where lane='main') is not null,'resume w/o pending completes');
update direct_sources set full_scan='pending' where id='s1';
update direct_lanes set full_scan = '{"id":"z","status":"paused"}' where lane='main';
select direct_full_scan('main','resume');
select pg_temp.check((select full_scan->>'status' from direct_lanes where lane='main')='running','resume with pending stays running');
update direct_sources set full_scan=null;
update direct_lanes set full_scan=null;

-- upsert conflict path updates fields, preserves first_seen
select direct_apply_source_result('{"source":{"id":"s1","status":"ok","error":null,"lastChecked":"2026-11-12T13:00:00Z","nextCheck":"2026-11-12T13:30:00Z","count":1,"ats":"lever:example","url":"https://example.com","baseline":true,"known":{},"fullScan":null},"upsert":[{"id":"j1","sourceId":"s1","company":"Example","title":"Frontend v2","url":"https://example.com/j1","applyUrl":"","description":"Next","locations":["Kyiv","Remote"],"remote":"hybrid","published":null,"firstSeen":"2030-01-01T00:00:00Z","lastSeen":"2026-11-12T13:00:00Z","updatedAt":"2026-11-12T13:00:00Z","isNew":false,"closed":false,"viewed":true,"match":{"kind":"review","score":3,"technologies":[],"evidence":[],"reason":""}}],"close":[],"queue":[],"lane":"main","lastScan":null}'::jsonb);
select pg_temp.check((select title='Frontend v2' and locations='{Kyiv,Remote}' and remote='hybrid' and not viewed and match_kind='review' and is_new from direct_jobs where id='j1'),'upsert updates fields, keeps marks');
select pg_temp.check((select first_seen='2026-11-12T10:00:00Z' from direct_jobs where id='j1'),'first_seen preserved');

-- claim behaviours
update direct_settings set settings = settings || '{"autoApply":true,"dailyLimit":10}', candidate='{"name":"A","email":"a@b.c","phone":"","linkedin":"","github":"","location":""}', resume_name='cv.pdf';
delete from direct_applications;
update direct_jobs set closed=false, last_seen=now(), match_kind='match' where id='j1';
-- blocked while either lane full scan running
update direct_lanes set full_scan='{"id":"q","status":"running"}' where lane='startups';
insert into direct_applications(id,job_id,status) values ('a1','j1','queued');
select pg_temp.check(direct_claim_application() is null,'blocked by running startups scan');
update direct_lanes set full_scan=null where lane='startups';
update direct_lanes set full_scan='{"id":"q","status":"running"}' where lane='main';
select pg_temp.check(direct_claim_application() is null,'blocked by running main scan');
update direct_lanes set full_scan=null where lane='main';
-- missing candidate pieces
update direct_settings set candidate = candidate || '{"name":""}';
select pg_temp.check(direct_claim_application() is null,'blocked: no name');
update direct_settings set candidate = candidate || '{"name":"A","email":""}';
select pg_temp.check(direct_claim_application() is null,'blocked: no email');
update direct_settings set candidate = candidate || '{"email":"a@b.c"}', resume_name='';
select pg_temp.check(direct_claim_application() is null,'blocked: no resume');
update direct_settings set resume_name='cv.pdf';
select pg_temp.check((select status from direct_applications where id='a1')='queued','still queued after blocks');
-- daily limit
update direct_settings set settings = settings || '{"dailyLimit":1}';
insert into direct_jobs(id,source_id,company,title,url,first_seen,last_seen,updated_at,match,match_kind) values ('j5','s1','E','T','u',now(),now(),now(),'{"kind":"match"}','match');
insert into direct_applications(id,job_id,status,updated_at) values ('a5','j5','submitted',now());
select pg_temp.check(direct_claim_application() is null,'daily limit blocks');
update direct_settings set settings = settings || '{"dailyLimit":10}';
-- stale processing/submitting
update direct_applications set status='processing', updated_at=now()-interval '3 minutes' where id='a1';
update direct_applications set status='submitting', updated_at=now()-interval '3 minutes' where id='a5';
select direct_claim_application();
select pg_temp.check((select status from direct_applications where id='a1')='needs_input','stale processing -> needs_input');
select pg_temp.check((select status from direct_applications where id='a5')='uncertain','stale submitting -> uncertain');
select pg_temp.check((select message from direct_applications where id='a1')='Worker перервався. Перевір результат перед повторною дією.','stale message');
-- cancel paths
delete from direct_applications;
insert into direct_applications(id,job_id,status) values ('a1','j1','queued');
update direct_jobs set closed=true where id='j1';
select pg_temp.check(direct_claim_application() is null,'closed job returns null');
select pg_temp.check((select status||message from direct_applications where id='a1')='cancelledВакансія закрита','closed job cancelled');
update direct_jobs set closed=false, match_kind='review' where id='j1';
update direct_applications set status='queued', message='' where id='a1';
select pg_temp.check(direct_claim_application() is null,'review+dispatch returns null');
select pg_temp.check((select status from direct_applications where id='a1')='cancelled','review+dispatch cancelled');
-- stale last_seen resets source next_check
update direct_jobs set match_kind='match', last_seen=now()-interval '31 minutes' where id='j1';
update direct_applications set status='queued' where id='a1';
update direct_sources set next_check=now() where id='s1';
select pg_temp.check(direct_claim_application() is null,'stale last_seen returns null');
select pg_temp.check((select next_check is null from direct_sources where id='s1'),'source next_check cleared');
select pg_temp.check((select status from direct_applications where id='a1')='queued','stale job stays queued');

-- upsert never overwrites marks or ownership
update direct_jobs set viewed=true where id='j1';
select direct_apply_source_result('{"source":{"id":"s2","status":"ok","error":null,"lastChecked":"2026-11-12T14:00:00Z","nextCheck":"2026-11-12T14:30:00Z","count":1,"ats":"ashby:st","url":"https://jobs.ashbyhq.com/st","baseline":true,"known":{},"fullScan":null},"upsert":[{"id":"j1","sourceId":"s2","company":"Startup","title":"Frontend v3","url":"https://example.com/j1","applyUrl":"","description":"x","locations":[],"remote":"remote","published":null,"firstSeen":"2026-11-12T14:00:00Z","lastSeen":"2026-11-12T14:00:00Z","updatedAt":"2026-11-12T14:00:00Z","isNew":false,"closed":false,"viewed":false,"match":{"kind":"match","score":9,"technologies":[],"evidence":[],"reason":""}}],"close":[],"queue":[],"lane":"startups","lastScan":null}'::jsonb);
select pg_temp.check((select viewed from direct_jobs where id='j1'),'viewed=true survives upsert with viewed=false');
select pg_temp.check((select is_new from direct_jobs where id='j1'),'is_new true is never reset by upsert');
select pg_temp.check((select source_id from direct_jobs where id='j1')='s1','existing source_id preserved');
select pg_temp.check((select title from direct_jobs where id='j1')='Frontend v3','other fields still updated');
select pg_temp.check((select first_seen='2026-11-12T10:00:00Z' from direct_jobs where id='j1'),'first_seen still preserved');
