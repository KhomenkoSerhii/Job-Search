-- One transaction, so now() is the same in every statement.
begin;
create or replace function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin if not coalesce(ok,false) then raise exception 'FAILED: %', label; end if; end $$;

delete from direct_jobs; delete from direct_sources; delete from direct_tick_daily; delete from direct_stats_daily;

insert into direct_sources(id,name,url,enabled,status,grp,next_check) values
 ('s1','A','https://a.example',true,'ok',null,now()),
 ('s2','B','https://b.example',true,'error',null,now() - interval '3 hours'),
 ('s3','C','https://c.example',true,'pending','startups',null),
 ('s4','D','https://d.example',false,'ok',null,null);
insert into direct_jobs(id,source_id,company,title,url,first_seen,last_seen,updated_at,closed,viewed,match,match_kind,open_to_ua,stack) values
 ('j1','s1','A','React','https://j/1',now() - interval '2 hours',now(),now(),false,false,'{}','match',true,'{React}'),
 ('j2','s1','A','AI Engineer','https://j/2',now() - interval '3 days',now(),now(),false,true,'{}','match',false,'{AI-native,TypeScript}'),
 ('j3','s3','C','Frontend?','https://j/3',now() - interval '10 days',now(),now(),false,false,'{}','review',null,'{}'),
 ('j4','s2','B','Go','https://j/4',now() - interval '40 days',now(),now(),true,false,'{}','skip',null,'{}');

select pg_temp.check((direct_stats()->'sources') = '{"total":4,"enabled":3,"ok":1,"error":1,"pending":1,"startups":1,"overdue":1,"active30d":2}'::jsonb, 'source counters');
select pg_temp.check((direct_stats()->'jobs') = '{"open":3,"found1d":1,"found7d":2,"found30d":3,"matches":2,"matches1d":1,"matches7d":2,"reviews":1,"aiNative":1,"openToUa":1,"viewed":1}'::jsonb, 'job counters');

-- Ticks add up per Kyiv day and lane; the tick log itself still gets the entry.
select direct_log_tick('{"lane":"main","checked":40,"errors":2,"newJobs":1,"durationMs":30000}');
select direct_log_tick('{"lane":"main","checked":10,"errors":0,"newJobs":0,"durationMs":5000}');
select direct_log_tick('{"lane":"startups","checked":7}');
select pg_temp.check((direct_stats()->'today'->'main') = '{"ticks":2,"checked":50,"errors":2,"newJobs":1,"durationMs":35000}'::jsonb, 'main lane sums');
select pg_temp.check((direct_stats()->'today'->'startups'->>'checked')::int = 7, 'startup lane sums');
select pg_temp.check((select count(*) from direct_tick_log where checked in (40, 10, 7)) = 3, 'tick log still written');

-- The snapshot is one row per day, replaced by later runs; the report returns it with the tick sums.
select direct_stats_snapshot();
update direct_jobs set viewed = true where id = 'j1';
select direct_stats_snapshot();
select pg_temp.check((select count(*) from direct_stats_daily) = 1, 'one snapshot a day');
select pg_temp.check((select stats->'jobs'->>'viewed' from direct_stats_daily)::int = 2, 'later snapshot replaces the earlier');
insert into direct_stats_daily values (direct_kyiv_day() - 200, now(), '{}');
select pg_temp.check(jsonb_array_length(direct_stats_report(90)->'days') = 1, 'report: only the asked days');
select pg_temp.check(jsonb_array_length(direct_stats_report(90)->'ticks') = 2, 'report: tick sums per lane');
select pg_temp.check((direct_stats_report()->'now'->'jobs'->>'open')::int = 3, 'report: counters now');
rollback;
