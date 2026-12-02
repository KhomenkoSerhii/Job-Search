create or replace function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin if not coalesce(ok,false) then raise exception 'FAILED: %', label; end if; end $$;

create or replace function pg_temp.ids(sort text, c jsonb default null, n int default 50) returns text language sql as $$
  select coalesce(string_agg(x->>'id', ',' order by ord), '')
  from jsonb_array_elements(direct_feed(jsonb_build_object('q', 'SortCo', 'sort', sort), c, n)->'jobs') with ordinality as t(x, ord)
$$;

-- every stored date format is read; anything else is unknown instead of an error
select pg_temp.check(direct_published_at('2026-11-18T12:19:08-05:00')='2026-11-18T17:19:08Z','iso with an offset');
select pg_temp.check(direct_published_at('2026-10-26')='2026-10-26T00:00:00Z','date only is UTC midnight');
select pg_temp.check(direct_published_at('Nov 13, 2026')='2026-11-13T00:00:00Z','month name');
select pg_temp.check(direct_published_at('2026-13-45') is null,'invalid date');
select pg_temp.check(direct_published_at('yesterday-ish') is null,'free text');
select pg_temp.check(direct_published_at(null) is null,'null');

insert into direct_sources(id,name,url,enabled,status) values ('so','SortCo','https://sort.example',true,'ok');
insert into direct_jobs(id,source_id,company,title,url,remote,published,first_seen,last_seen,updated_at,match,match_kind,role) values
 ('s1','so','SortCo','Old post, found last','https://s/1','remote','2026-09-01','2026-12-01T12:00Z',now(),now(),'{"kind":"skip"}','skip','backend'),
 ('s2','so','SortCo','New post, found first','https://s/2','remote','2026-11-30T10:00:00.000Z','2026-12-01T10:00Z',now(),now(),'{"kind":"skip"}','skip','backend'),
 ('s3','so','SortCo','No publish date','https://s/3','remote',null,'2026-12-01T11:00Z',now(),now(),'{"kind":"skip"}','skip','backend'),
 ('s4','so','SortCo','Same post date','https://s/4','remote','2026-09-01','2026-12-01T09:00Z',now(),now(),'{"kind":"skip"}','skip','backend');

select pg_temp.check(pg_temp.ids('found')='s1,s3,s2,s4','by found date');
select pg_temp.check((direct_feed('{"q":"SortCo"}', null, 50)->'jobs'->0->>'id')='s1','no sort means the found date');
select pg_temp.check(pg_temp.ids('posted')='s3,s2,s4,s1','by publish date, found date when unknown, ties by id');
select pg_temp.check((direct_feed('{"q":"SortCo","sort":"posted"}', null, 1)->'jobs'->0->'posted_at')='null'::jsonb,'unknown publish date stays null');

-- keyset pages
select pg_temp.check(pg_temp.ids('posted','{"firstSeen":"2026-12-01T11:00:00Z","postedAt":"2026-12-01T11:00:00Z","id":"s3"}',1)='s2','posted page 2');
select pg_temp.check(pg_temp.ids('posted','{"firstSeen":"2026-12-01T09:00:00Z","postedAt":"2026-09-01T00:00:00Z","id":"s4"}',1)='s1','posted page after a tie');
select pg_temp.check(pg_temp.ids('found','{"firstSeen":"2026-12-01T11:00:00Z","postedAt":"2026-12-01T11:00:00Z","id":"s3"}',1)='s2','found page 2 ignores postedAt');

select pg_temp.check(not has_function_privilege('anon','direct_feed(jsonb,jsonb,int)','execute'),'anon still cannot execute direct_feed');
