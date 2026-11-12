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
 select value into r0 from direct_revision;
 update direct_sources set name='Example Co' where id='s1';
 perform pg_temp.check((select value from direct_revision)>r0,'revision bump');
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
 "upsert":[{"id":"j1","sourceId":"s1","company":"Example","title":"Frontend","url":"https://example.com/j1","applyUrl":"https://example.com/j1/apply","description":"React","locations":["Remote"],"remote":"remote","published":null,"firstSeen":"2026-11-12T10:00:00Z","lastSeen":"2026-11-12T10:00:00Z","updatedAt":"2026-11-12T10:00:00Z","isNew":true,"closed":false,"viewed":false,"match":{"kind":"match","score":9,"technologies":[],"evidence":[],"reason":""}}],
 "close":[],
 "queue":["j1"],
 "lane":"main",
 "lastScan":"2026-11-12T10:00:00Z"
}'::jsonb);
select pg_temp.check((select match_kind from direct_jobs where id='j1')='match','job upserted with match_kind');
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
select pg_temp.check((select full_scan from direct_sources where id='s2') is null,'startup source untouched');
select pg_temp.check((select full_scan->>'status' from direct_lanes where lane='main')='running','lane running');
do $$ begin perform direct_full_scan('main','start'); raise exception 'should have failed'; exception when others then
 if sqlerrm='should have failed' then raise; end if; end $$;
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
