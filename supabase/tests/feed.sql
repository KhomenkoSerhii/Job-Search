create or replace function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin if not coalesce(ok,false) then raise exception 'FAILED: %', label; end if; end $$;

insert into direct_sources(id,name,url,ats,enabled,status,grp,known) values
 ('fs','FeedCo','https://feed.example','lever:feed',true,'pending',null,'{}')
on conflict (id) do nothing;

-- class fields are stored
select direct_apply_source_result('{
 "source":{"id":"fs","status":"ok","error":null,"lastChecked":"2026-12-01T10:00:00Z","nextCheck":"2026-12-01T10:30:00Z","count":3,"ats":"lever:feed","url":"https://feed.example","baseline":true,"known":{},"fullScan":null},
 "upsert":[
  {"id":"f1","sourceId":"fs","company":"FeedCo","title":"Senior Backend Engineer","url":"https://feed.example/1","description":"Go","locations":["Remote"],"remote":"remote","published":null,"firstSeen":"2026-12-01T10:00:00Z","lastSeen":"2026-12-01T10:00:00Z","updatedAt":"2026-12-01T10:00:00Z","isNew":false,"closed":false,"viewed":false,"match":{"kind":"skip","score":0,"technologies":[],"evidence":[],"reason":""},"role":"backend","seniority":"senior","regions":["europe"],"openToUa":true,"salary":{"min":5000,"max":null,"currency":"USD","period":"month"},"stack":["Golang","PostgreSQL"]},
  {"id":"f2","sourceId":"fs","company":"FeedCo","title":"Fullstack Developer","url":"https://feed.example/2","description":"React","locations":["Remote US"],"remote":"remote","published":null,"firstSeen":"2026-12-01T11:00:00Z","lastSeen":"2026-12-01T11:00:00Z","updatedAt":"2026-12-01T11:00:00Z","isNew":false,"closed":false,"viewed":false,"match":{"kind":"skip","score":0,"technologies":[],"evidence":[],"reason":""},"role":"fullstack","seniority":null,"regions":["us"],"openToUa":false,"salary":null,"stack":["React"]},
  {"id":"f3","sourceId":"fs","company":"FeedCo","title":"Frontend Engineer","url":"https://feed.example/3","description":"React","locations":["Kyiv"],"remote":"office","published":null,"firstSeen":"2026-12-01T12:00:00Z","lastSeen":"2026-12-01T12:00:00Z","updatedAt":"2026-12-01T12:00:00Z","isNew":false,"closed":false,"viewed":false,"match":{"kind":"match","score":70,"technologies":[],"evidence":[],"reason":""},"role":"frontend","seniority":null,"regions":["ukraine"],"openToUa":true,"salary":null,"stack":["React"]}
 ],
 "close":[],"queue":[],"lane":"main","lastScan":null}'::jsonb);
select pg_temp.check((select role from direct_jobs where id='f1')='backend','role stored');
select pg_temp.check((select regions from direct_jobs where id='f1')='{europe}'::text[],'regions stored');
select pg_temp.check((select stack from direct_jobs where id='f1')='{Golang,PostgreSQL}'::text[],'stack stored');
select pg_temp.check((select (salary->>'min')::int from direct_jobs where id='f1')=5000,'salary stored');

-- the feed lists remote engineering rows only, newest first
select pg_temp.check((select (direct_feed('{}'::jsonb, null, 50)->>'total')::int)=2,'office match is not in the feed');
select pg_temp.check((select direct_feed('{}'::jsonb, null, 50)->'jobs'->0->>'id')='f2','newest first');

-- filters
select pg_temp.check((select (direct_feed('{"roles":["backend"]}'::jsonb, null, 50)->>'total')::int)=1,'role filter');
select pg_temp.check((select (direct_feed('{"openToUa":true}'::jsonb, null, 50)->>'total')::int)=1,'openToUa hides false');
select pg_temp.check((select (direct_feed('{"salary":true}'::jsonb, null, 50)->>'total')::int)=1,'salary filter');
select pg_temp.check((select (direct_feed('{"stack":["React"]}'::jsonb, null, 50)->>'total')::int)=1,'stack filter');
select pg_temp.check((select (direct_feed('{"seniority":["senior"]}'::jsonb, null, 50)->>'total')::int)=1,'seniority filter');
select pg_temp.check((select (direct_feed('{"q":"fullstack"}'::jsonb, null, 50)->>'total')::int)=1,'text filter');

-- keyset cursor: page 1 has f2, page 2 after f2 has f1
select pg_temp.check((select direct_feed('{}'::jsonb, null, 1)->'jobs'->0->>'id')='f2','page 1');
select pg_temp.check((select direct_feed('{}'::jsonb, '{"firstSeen":"2026-12-01T11:00:00Z","id":"f2"}'::jsonb, 1)->'jobs'->0->>'id')='f1','page 2');
select pg_temp.check(not ((direct_feed('{}'::jsonb, null, 50)->'jobs'->0) ? 'description'),'no description in the list');

-- purge: only closed, old, unviewed skip rows without an application
update direct_jobs set closed=true, last_seen=now()-interval '15 days' where id in ('f1','f2','f3');
update direct_jobs set viewed=true where id='f2';
select pg_temp.check(direct_feed_purge()=1,'purge removes one row');
select pg_temp.check(not exists(select 1 from direct_jobs where id='f1'),'old closed skip row purged');
select pg_temp.check(exists(select 1 from direct_jobs where id='f2'),'viewed row kept');
select pg_temp.check(exists(select 1 from direct_jobs where id='f3'),'match row kept');
