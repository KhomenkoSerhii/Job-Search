-- Supabase enables pg_safeupdate, which rejects UPDATE/DELETE without WHERE even inside
-- functions. These two functions updated the direct_settings singleton without WHERE.
-- create or replace keeps existing grants (execute only for service_role).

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
                           first_seen, last_seen, updated_at, is_new, closed, viewed, match, match_kind, flags)
  select r.id, r."sourceId", r.company, r.title, r.url, coalesce(r."applyUrl", ''), coalesce(r.description, ''),
         coalesce(array(select jsonb_array_elements_text(r.locations)), '{}'::text[]),
         coalesce(r.remote, 'unknown'), r.published, r."firstSeen", r."lastSeen", r."updatedAt",
         coalesce(r."isNew", false), coalesce(r.closed, false), coalesce(r.viewed, false), r.match, r.match->>'kind', coalesce(r.flags, '[]'::jsonb)
  from jsonb_to_recordset(coalesce(p->'upsert', '[]'::jsonb)) as r(
    id text, "sourceId" text, company text, title text, url text, "applyUrl" text, description text,
    locations jsonb, remote text, published text, "firstSeen" timestamptz, "lastSeen" timestamptz,
    "updatedAt" timestamptz, "isNew" boolean, closed boolean, viewed boolean, match jsonb, flags jsonb)
  on conflict (id) do update set
    company = excluded.company, title = excluded.title, url = excluded.url,
    apply_url = excluded.apply_url, description = excluded.description, locations = excluded.locations,
    remote = excluded.remote, published = excluded.published, last_seen = excluded.last_seen,
    updated_at = excluded.updated_at, closed = excluded.closed,
    -- marks and ownership are never overwritten by a scan: a slow fetch could otherwise undo a user's "viewed",
    -- and a URL listed by two sources keeps its first owner.
    is_new = direct_jobs.is_new or excluded.is_new, viewed = direct_jobs.viewed, match = excluded.match, match_kind = excluded.match_kind,
    flags = excluded.flags;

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

create or replace function direct_full_scan(p_lane text, p_action text) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
declare cur jsonb; any_pending boolean;
begin
  select full_scan into cur from direct_lanes where lane = p_lane for update;
  if not found then raise exception 'Невідома лінія'; end if;
  if p_action = 'start' then
    if cur is not null and cur->>'status' <> 'completed' then raise exception 'Обхід уже є — продовж його'; end if;
    update direct_settings set settings = settings || '{"autoApply":false}'::jsonb where id = 1;
    delete from direct_jobs j
     where j.source_id in (select id from direct_sources where coalesce(grp, 'main') = p_lane)
       and j.viewed = false
       and not exists (select 1 from direct_applications a where a.job_id = j.id);
    update direct_sources set known = '{}'::jsonb, baseline = false, count = 0,
           full_scan = case when enabled then 'pending' else null end
     where coalesce(grp, 'main') = p_lane;
    select exists (select 1 from direct_sources where coalesce(grp, 'main') = p_lane and full_scan = 'pending') into any_pending;
    update direct_lanes set full_scan = jsonb_build_object('id', gen_random_uuid(),
        'status', case when any_pending then 'running' else 'completed' end, 'startedAt', now())
     where lane = p_lane;
  elsif p_action in ('pause', 'resume') then
    if cur is null or cur->>'status' = 'completed' then raise exception 'Немає активного обходу'; end if;
    select exists (select 1 from direct_sources where coalesce(grp, 'main') = p_lane and full_scan = 'pending') into any_pending;
    if p_action = 'resume' and not any_pending then
      update direct_lanes set full_scan = full_scan || jsonb_build_object('status', 'completed', 'finishedAt', now())
       where lane = p_lane;
    else
      update direct_lanes set full_scan = full_scan || jsonb_build_object('status', case when p_action = 'pause' then 'paused' else 'running' end)
       where lane = p_lane;
    end if;
  else
    raise exception 'Невідома дія';
  end if;
end $$;
