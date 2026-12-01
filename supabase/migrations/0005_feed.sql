-- Feed: classification columns, scan writes with the new fields, feed query and purge.
alter table direct_jobs
  add column if not exists role text,
  add column if not exists seniority text,
  add column if not exists regions text[] not null default '{}',
  add column if not exists open_to_ua boolean,
  add column if not exists salary jsonb,
  add column if not exists stack text[] not null default '{}';

create index if not exists direct_jobs_feed_list on direct_jobs (first_seen desc, id desc)
  where not closed and role is not null and remote = 'remote';

-- Same as 0003 plus the class fields. create or replace keeps existing grants.
create or replace function direct_apply_source_result(p jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare s jsonb := p->'source';
begin
  update direct_sources set
    status = s->>'status',
    error = s->>'error',
    last_checked = (s->>'lastChecked')::timestamptz,
    next_check = (s->>'nextCheck')::timestamptz,
    count = (s->>'count')::int,
    ats = s->>'ats',
    url = coalesce(s->>'url', url),
    baseline = coalesce((s->>'baseline')::boolean, baseline),
    known = coalesce(s->'known', known),
    full_scan = coalesce(s->>'fullScan', full_scan)
  where id = s->>'id';

  insert into direct_jobs (id, source_id, company, title, url, apply_url, description, locations, remote, published,
                           first_seen, last_seen, updated_at, is_new, closed, viewed, match, match_kind, flags,
                           role, seniority, regions, open_to_ua, salary, stack)
  select r.id, r."sourceId", r.company, r.title, r.url, coalesce(r."applyUrl", ''), coalesce(r.description, ''),
         coalesce(array(select jsonb_array_elements_text(r.locations)), '{}'::text[]),
         coalesce(r.remote, 'unknown'), r.published, r."firstSeen", r."lastSeen", r."updatedAt",
         coalesce(r."isNew", false), coalesce(r.closed, false), coalesce(r.viewed, false), r.match, r.match->>'kind', coalesce(r.flags, '[]'::jsonb),
         r.role, r.seniority,
         coalesce(array(select jsonb_array_elements_text(r.regions)), '{}'::text[]),
         r."openToUa", r.salary,
         coalesce(array(select jsonb_array_elements_text(r.stack)), '{}'::text[])
  from jsonb_to_recordset(coalesce(p->'upsert', '[]'::jsonb)) as r(
    id text, "sourceId" text, company text, title text, url text, "applyUrl" text, description text,
    locations jsonb, remote text, published text, "firstSeen" timestamptz, "lastSeen" timestamptz,
    "updatedAt" timestamptz, "isNew" boolean, closed boolean, viewed boolean, match jsonb, flags jsonb,
    role text, seniority text, regions jsonb, "openToUa" boolean, salary jsonb, stack jsonb)
  on conflict (id) do update set
    company = excluded.company, title = excluded.title, url = excluded.url,
    apply_url = excluded.apply_url, description = excluded.description, locations = excluded.locations,
    remote = excluded.remote, published = excluded.published, last_seen = excluded.last_seen,
    updated_at = excluded.updated_at, closed = excluded.closed,
    -- marks and ownership are never overwritten by a scan: a slow fetch could otherwise undo a user's "viewed",
    -- and a URL listed by two sources keeps its first owner.
    is_new = direct_jobs.is_new or excluded.is_new, viewed = direct_jobs.viewed, match = excluded.match, match_kind = excluded.match_kind,
    flags = excluded.flags,
    role = excluded.role, seniority = excluded.seniority, regions = excluded.regions,
    open_to_ua = excluded.open_to_ua, salary = excluded.salary, stack = excluded.stack;

  update direct_jobs set closed = true
   where id in (select jsonb_array_elements_text(coalesce(p->'close', '[]'::jsonb)));

  insert into direct_applications (id, job_id, dispatch, status, message)
  select 'app-' || j, j, true, 'queued', 'У черзі на перевірку форми'
  from jsonb_array_elements_text(coalesce(p->'queue', '[]'::jsonb)) j
  on conflict (job_id) do nothing;

  if p->>'lastScan' is not null then
    update direct_settings set last_scan = (p->>'lastScan')::timestamptz where id = 1;
  end if;

  if exists (select 1 from direct_lanes where lane = p->>'lane' and full_scan->>'status' = 'running')
     and not exists (select 1 from direct_sources where coalesce(grp, 'main') = p->>'lane' and full_scan = 'pending') then
    update direct_lanes set full_scan = full_scan || jsonb_build_object('status', 'completed', 'finishedAt', now())
     where lane = p->>'lane';
  end if;
end $$;

create or replace function direct_feed(p_filter jsonb, p_cursor jsonb, p_limit int) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with f as (
    select j.* from direct_jobs j
    where not j.closed and j.role is not null and j.remote = 'remote'
      and (coalesce(p_filter->>'q', '') = ''
           or (j.title || ' ' || j.company) ilike '%' || (p_filter->>'q') || '%')
      and (jsonb_array_length(coalesce(p_filter->'roles', '[]'::jsonb)) = 0
           or j.role in (select jsonb_array_elements_text(p_filter->'roles')))
      and (jsonb_array_length(coalesce(p_filter->'seniority', '[]'::jsonb)) = 0
           or j.seniority in (select jsonb_array_elements_text(p_filter->'seniority')))
      and (not coalesce((p_filter->>'openToUa')::boolean, false) or j.open_to_ua is distinct from false)
      and (not coalesce((p_filter->>'salary')::boolean, false) or j.salary is not null)
      and (jsonb_array_length(coalesce(p_filter->'stack', '[]'::jsonb)) = 0
           or j.stack && array(select jsonb_array_elements_text(p_filter->'stack')))
  )
  select jsonb_build_object(
    'total', (select count(*) from f),
    'jobs', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.first_seen desc, x.id desc) from (
        select id, source_id, company, title, url, apply_url, locations, published, first_seen,
               role, seniority, regions, open_to_ua, salary, stack, flags
        from f
        where p_cursor is null
           or (f.first_seen, f.id) < ((p_cursor->>'firstSeen')::timestamptz, p_cursor->>'id')
        order by first_seen desc, id desc
        limit greatest(1, least(coalesce(p_limit, 50), 100))
      ) x), '[]'::jsonb));
$$;

create or replace function direct_feed_purge() returns int
language plpgsql security definer set search_path = public, pg_temp as $$
declare n int;
begin
  delete from direct_jobs j
   where j.match_kind = 'skip' and j.closed and not j.viewed
     and j.last_seen < now() - interval '14 days'
     and not exists (select 1 from direct_applications a where a.job_id = j.id);
  get diagnostics n = row_count;
  return n;
end $$;

revoke execute on function direct_feed(jsonb, jsonb, int), direct_feed_purge() from public, anon, authenticated;
grant execute on function direct_feed(jsonb, jsonb, int), direct_feed_purge() to service_role;
