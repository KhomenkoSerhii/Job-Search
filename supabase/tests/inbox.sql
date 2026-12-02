create or replace function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin if not coalesce(ok,false) then raise exception 'FAILED: %', label; end if; end $$;

-- ids of one inbox page, in order
create or replace function pg_temp.ids(f jsonb, c jsonb default null, n int default 50) returns text language sql as $$
  select coalesce(string_agg(x->>'id', ',' order by ord), '')
  from jsonb_array_elements(direct_inbox(f || '{"q":"InboxCo"}'::jsonb, c, n)->'jobs') with ordinality as t(x, ord)
$$;

insert into direct_sources(id,name,url,enabled,status,grp) values
 ('im','InboxCo main','https://inbox-main.example',true,'ok',null),
 ('is','InboxCo startups','https://inbox-startups.example',true,'ok','startups');

insert into direct_jobs(id,source_id,company,title,url,remote,first_seen,last_seen,updated_at,closed,viewed,match,match_kind,role,seniority,open_to_ua,salary,stack) values
 ('i1','im','InboxCo','React Developer','https://i/1','office','2026-12-01T10:00Z',now(),now(),false,false,'{"kind":"match"}','match','frontend','senior',true,'{"min":1}','{React}'),
 ('i2','im','InboxCo','Go Engineer','https://i/2','remote','2026-12-01T11:00Z',now(),now(),false,false,'{"kind":"skip"}','skip','backend','mid',false,null,'{Golang}'),
 ('i3','is','InboxCo','Frontend Engineer','https://i/3','remote','2026-12-01T12:00Z',now(),now(),false,false,'{"kind":"match"}','match','frontend',null,null,null,'{React}'),
 ('i4','is','InboxCo','Product Engineer','https://i/4','unknown','2026-12-01T12:00Z',now(),now(),false,false,'{"kind":"review"}','review',null,null,null,null,'{}'),
 ('i5','im','InboxCo','Seen React','https://i/5','remote','2026-12-01T13:00Z',now(),now(),false,true,'{"kind":"match"}','match','frontend',null,true,null,'{React}'),
 ('i6','im','InboxCo','Closed React','https://i/6','remote','2026-12-01T14:00Z',now(),now(),true,false,'{"kind":"match"}','match','frontend',null,true,null,'{React}'),
 ('i7','is','InboxCo','Accountant','https://i/7','remote','2026-12-01T15:00Z',now(),now(),false,false,'{"kind":"skip"}','skip',null,null,null,null,'{}');

-- segments: unviewed by default, closed never, newest first (ties by id)
select pg_temp.check(pg_temp.ids('{"segment":"matches"}')='i3,i1','matches in both lanes, any arrangement');
select pg_temp.check(pg_temp.ids('{"segment":"matches","includeReview":true}')='i4,i3,i1','review rows on request');
select pg_temp.check(pg_temp.ids('{"segment":"engineering"}')='i3,i2','remote rows with a role');
select pg_temp.check(pg_temp.ids('{"segment":"startups"}')='i3','startup lane: React matches only');
select pg_temp.check(pg_temp.ids('{"segment":"startups","includeReview":true}')='i4,i3','startup review rows on request');
select pg_temp.check(pg_temp.ids('{"segment":"matches","show":"all"}')='i5,i3,i1','all rows on request');
select pg_temp.check(pg_temp.ids('{"segment":"nope"}')='','unknown segment is empty');
select pg_temp.check(pg_temp.ids('{}')='','missing segment is empty');

-- common filters
select pg_temp.check(pg_temp.ids('{"segment":"matches","remoteOnly":true}')='i3','remoteOnly');
select pg_temp.check(pg_temp.ids('{"segment":"engineering","openToUa":true}')='i3','openToUa keeps unknown, hides false');
select pg_temp.check(pg_temp.ids('{"segment":"engineering","roles":["backend"]}')='i2','roles');
select pg_temp.check(pg_temp.ids('{"segment":"matches","seniority":["senior"]}')='i1','seniority');
select pg_temp.check(pg_temp.ids('{"segment":"matches","salary":true}')='i1','salary');
select pg_temp.check(pg_temp.ids('{"segment":"engineering","stack":["Golang"]}')='i2','stack');

-- counts follow the common filters and ignore the open segment, the cursor and the limit
select pg_temp.check((direct_inbox('{"segment":"matches","q":"InboxCo"}', null, 1)->'counts')='{"matches":2,"engineering":2,"startups":1}'::jsonb,'counts');
select pg_temp.check((direct_inbox('{"segment":"startups","q":"InboxCo","remoteOnly":true}', null, 50)->'counts')='{"matches":1,"engineering":2,"startups":1}'::jsonb,'counts with a filter');

-- keyset cursor, including a tie on first_seen
select pg_temp.check(pg_temp.ids('{"segment":"startups","includeReview":true}', null, 1)='i4','page 1');
select pg_temp.check(pg_temp.ids('{"segment":"startups","includeReview":true}', '{"firstSeen":"2026-12-01T12:00:00Z","id":"i4"}', 1)='i3','page 2 after a tie');
select pg_temp.check(not (direct_inbox('{"segment":"matches"}', null, 1)->'jobs'->0 ? 'description'),'no description in the list');

-- only service_role may call it
select pg_temp.check(not has_function_privilege('anon','direct_inbox(jsonb,jsonb,int)','execute'),'anon cannot execute');
select pg_temp.check(not has_function_privilege('authenticated','direct_inbox(jsonb,jsonb,int)','execute'),'authenticated cannot execute');
select pg_temp.check(has_function_privilege('service_role','direct_inbox(jsonb,jsonb,int)','execute'),'service_role can execute');

-- 0010: sort by publish date, no-flags filter, search over the stack
update direct_jobs set published = '2026-11-30' where id = 'i1';
update direct_jobs set published = '2026-09-01', flags = '[{"kind":"location","evidence":"US only"}]' where id = 'i3';
select pg_temp.check(pg_temp.ids('{"segment":"matches","sort":"posted"}')='i1,i3','publish date order');
select pg_temp.check(pg_temp.ids('{"segment":"matches","sort":"found"}')='i3,i1','found date order');
select pg_temp.check(pg_temp.ids('{"segment":"matches","sort":"posted"}','{"firstSeen":"2026-12-01T10:00:00Z","postedAt":"2026-11-30T00:00:00Z","id":"i1"}',1)='i3','publish date page 2');
select pg_temp.check(pg_temp.ids('{"segment":"matches","hideFlagged":true}')='i1','hideFlagged');
select pg_temp.check((direct_inbox('{"segment":"engineering","q":"golang"}', null, 50)->'jobs') @> '[{"id":"i2"}]','search over the stack');

-- 0011: which rows to show, other startup engineering rows, location flags
select pg_temp.check(pg_temp.ids('{"segment":"matches","show":"viewed"}')='i5','viewed rows only');
select pg_temp.check(pg_temp.ids('{"segment":"matches","show":"new"}')='i3,i1','new rows only');
insert into direct_jobs(id,source_id,company,title,url,remote,first_seen,last_seen,updated_at,match,match_kind,role,open_to_ua) values
 ('i8','is','InboxCo','Python Engineer','https://i/8','office','2026-12-01T09:00Z',now(),now(),'{"kind":"skip"}','skip','backend',true);
select pg_temp.check(pg_temp.ids('{"segment":"startups"}')='i3','other engineering rows are off by default');
select pg_temp.check(pg_temp.ids('{"segment":"startups","includeOther":true}')='i3,i8','other engineering rows on request, never unrelated ones');
-- i3 is open to UA by class but carries a location flag
select pg_temp.check(pg_temp.ids('{"segment":"matches","openToUa":true}')='i1','openToUa drops flagged matches');
select pg_temp.check(pg_temp.ids('{"segment":"startups","openToUa":true}')='','openToUa drops flagged startups');
select pg_temp.check(pg_temp.ids('{"segment":"engineering","openToUa":true}')='','openToUa drops flagged engineering rows');

-- 0012: AI-native roles; combined with other filters by AND
update direct_jobs set stack = '{AI-native,React}' where id = 'i1';
select pg_temp.check(pg_temp.ids('{"segment":"matches","aiNative":true}')='i1','aiNative');
select pg_temp.check(pg_temp.ids('{"segment":"matches","aiNative":true,"remoteOnly":true}')='','aiNative and remoteOnly');

-- 0013: the match score is listed
update direct_jobs set match = '{"kind":"match","score":71}' where id = 'i1';
select pg_temp.check((direct_inbox('{"segment":"matches","aiNative":true,"q":"InboxCo"}', null, 1)->'jobs'->0->>'score')='71','score in the list');
