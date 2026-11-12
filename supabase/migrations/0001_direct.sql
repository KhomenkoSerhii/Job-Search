create table direct_sources (
  id text primary key, name text not null, url text not null, ats text,
  enabled boolean not null default true,
  status text not null default 'pending' check (status in ('pending','ok','error','unsupported')),
  grp text check (grp is null or grp = 'startups'),
  dou text not null default '',
  last_checked timestamptz, next_check timestamptz, error text, count int,
  baseline boolean not null default false,
  known jsonb not null default '{}'::jsonb,
  full_scan text check (full_scan is null or full_scan in ('pending','ok','error','skipped'))
);
create index direct_sources_due on direct_sources (coalesce(grp,'main'), enabled, next_check nulls first);
create index direct_sources_full on direct_sources (coalesce(grp,'main'), full_scan) where full_scan = 'pending';

create table direct_jobs (
  id text primary key,
  source_id text not null references direct_sources(id) on delete cascade,
  company text not null, title text not null, url text not null, apply_url text not null default '',
  description text not null default '', locations text[] not null default '{}',
  remote text not null default 'unknown', published text,
  first_seen timestamptz not null, last_seen timestamptz not null, updated_at timestamptz not null,
  is_new boolean not null default false, closed boolean not null default false, viewed boolean not null default false,
  match jsonb not null, match_kind text not null,
  flags jsonb not null default '[]'::jsonb
);
create index direct_jobs_source on direct_jobs(source_id);
create index direct_jobs_feed on direct_jobs(match_kind, closed);

create table direct_applications (
  id text primary key,
  job_id text not null unique references direct_jobs(id) on delete cascade,
  dispatch boolean not null default true,
  status text not null check (status in ('queued','processing','needs_input','ready','submitting','submitted','uncertain','cancelled')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  message text not null default '', fields text[], answers jsonb not null default '{}'::jsonb, proof text
);

create table direct_settings (
  id int primary key default 1 check (id = 1),
  settings jsonb not null default '{"monitoring":true,"autoApply":false,"intervalMinutes":30,"dailyLimit":10}'::jsonb,
  candidate jsonb not null default '{"name":"","email":"","phone":"","linkedin":"","github":"","location":""}'::jsonb,
  resume_name text not null default '',
  worker_heartbeat timestamptz, worker_mode text, last_scan timestamptz,
  startups_refresh jsonb, total_catalog int not null default 0
);
insert into direct_settings default values;

create table direct_lanes (
  lane text primary key check (lane in ('main','startups')),
  lease_id uuid, lease_until timestamptz, full_scan jsonb
);
insert into direct_lanes(lane) values ('main'),('startups');

create table direct_tick_log (
  id bigserial primary key, at timestamptz not null default now(), lane text not null,
  checked int not null default 0, errors int not null default 0, new_jobs int not null default 0,
  duration_ms int not null default 0, note text not null default ''
);

-- Change counter for the UI. A sequence takes no row lock, so concurrent writers never serialise or deadlock on it.
create sequence direct_revision_seq;

create or replace function direct_bump_revision() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin perform nextval('direct_revision_seq'); return null; end $$;

-- Row-level triggers, so statements that change no rows do not bump. Updates fire only on a real change;
-- lease columns (direct_lanes) and heartbeat/last_scan/worker_mode (direct_settings) are excluded because they churn constantly.
create trigger direct_sources_rev_iud after insert or delete on direct_sources for each row execute function direct_bump_revision();
create trigger direct_sources_rev_u after update on direct_sources for each row when (old.* is distinct from new.*) execute function direct_bump_revision();
create trigger direct_jobs_rev_iud after insert or delete on direct_jobs for each row execute function direct_bump_revision();
create trigger direct_jobs_rev_u after update on direct_jobs for each row when (old.* is distinct from new.*) execute function direct_bump_revision();
create trigger direct_applications_rev_iud after insert or delete on direct_applications for each row execute function direct_bump_revision();
create trigger direct_applications_rev_u after update on direct_applications for each row when (old.* is distinct from new.*) execute function direct_bump_revision();
create trigger direct_settings_rev_iud after insert or delete on direct_settings for each row execute function direct_bump_revision();
create trigger direct_settings_rev_u after update on direct_settings for each row
  when ((old.settings, old.candidate, old.resume_name, old.startups_refresh, old.total_catalog)
        is distinct from (new.settings, new.candidate, new.resume_name, new.startups_refresh, new.total_catalog))
  execute function direct_bump_revision();
create trigger direct_lanes_rev_iud after insert or delete on direct_lanes for each row execute function direct_bump_revision();
create trigger direct_lanes_rev_u after update on direct_lanes for each row
  when (old.full_scan is distinct from new.full_scan) execute function direct_bump_revision();

create or replace function direct_revision() returns bigint
language sql stable security definer set search_path = public, pg_temp as $$
  select case when is_called then last_value else 0 end from direct_revision_seq
$$;

alter table direct_sources enable row level security;
alter table direct_jobs enable row level security;
alter table direct_applications enable row level security;
alter table direct_settings enable row level security;
alter table direct_lanes enable row level security;
alter table direct_tick_log enable row level security;
revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

create or replace function direct_claim_lease(p_lane text, p_lease uuid, p_seconds int) returns boolean
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update direct_lanes set lease_id = p_lease, lease_until = now() + make_interval(secs => p_seconds)
   where lane = p_lane and (lease_until is null or lease_until < now() or lease_id = p_lease);
  return found;
end $$;

create or replace function direct_release_lease(p_lane text, p_lease uuid) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  update direct_lanes set lease_id = null, lease_until = null where lane = p_lane and lease_id = p_lease;
end $$;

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

create or replace function direct_claim_application() returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare st jsonb; cand jsonb; rname text; app direct_applications; job direct_jobs;
begin
  select settings, candidate, resume_name into st, cand, rname from direct_settings where id = 1;
  if not coalesce((st->>'autoApply')::boolean, false) then return null; end if;
  if exists (select 1 from direct_lanes where full_scan->>'status' = 'running') then return null; end if;

  update direct_settings set worker_heartbeat = now() where id = 1;
  update direct_applications
     set status = case when status = 'submitting' then 'uncertain' else 'needs_input' end,
         message = 'Worker перервався. Перевір результат перед повторною дією.'
   where status in ('processing', 'submitting') and updated_at < now() - interval '2 minutes';

  if (select count(*) from direct_applications
       where status in ('submitted', 'submitting', 'uncertain') and updated_at::date = current_date)
     >= coalesce((st->>'dailyLimit')::int, 10) then return null; end if;
  if coalesce(cand->>'name', '') = '' or coalesce(cand->>'email', '') = '' or coalesce(rname, '') = '' then return null; end if;

  select * into app from direct_applications where status = 'queued' order by created_at limit 1 for update skip locked;
  if not found then return null; end if;
  select * into job from direct_jobs where id = app.job_id;
  if not found or job.closed or (job.match_kind <> 'match' and app.dispatch) then
    update direct_applications set status = 'cancelled', message = 'Вакансія закрита', updated_at = now() where id = app.id;
    return null;
  end if;
  if job.last_seen < now() - interval '30 minutes' then
    update direct_sources set next_check = null where id = job.source_id;
    return null;
  end if;
  update direct_applications set status = 'processing', updated_at = now() where id = app.id returning * into app;
  return jsonb_build_object(
    'application', jsonb_strip_nulls(jsonb_build_object('id', app.id, 'jobId', app.job_id, 'dispatch', app.dispatch,
       'status', app.status, 'createdAt', app.created_at, 'updatedAt', app.updated_at, 'message', app.message,
       'fields', to_jsonb(app.fields), 'answers', app.answers, 'proof', app.proof)),
    'job', jsonb_build_object('id', job.id, 'sourceId', job.source_id, 'company', job.company, 'title', job.title,
       'url', job.url, 'applyUrl', job.apply_url, 'description', job.description, 'locations', to_jsonb(job.locations),
       'remote', job.remote, 'published', job.published, 'firstSeen', job.first_seen, 'lastSeen', job.last_seen,
       'updatedAt', job.updated_at, 'isNew', job.is_new, 'closed', job.closed, 'viewed', job.viewed, 'match', job.match, 'flags', job.flags),
    'candidate', cand || jsonb_build_object('resumeName', rname));
end $$;

create or replace function direct_log_tick(p jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into direct_tick_log (lane, checked, errors, new_jobs, duration_ms, note)
  values (p->>'lane', coalesce((p->>'checked')::int, 0), coalesce((p->>'errors')::int, 0),
          coalesce((p->>'newJobs')::int, 0), coalesce((p->>'durationMs')::int, 0), coalesce(p->>'note', ''));
  delete from direct_tick_log where id <= (select max(id) - 300 from direct_tick_log);
end $$;

revoke execute on function direct_claim_lease(text, uuid, int), direct_release_lease(text, uuid),
  direct_apply_source_result(jsonb), direct_full_scan(text, text), direct_claim_application(),
  direct_log_tick(jsonb), direct_bump_revision(), direct_revision() from public, anon, authenticated;
grant execute on function direct_claim_lease(text, uuid, int), direct_release_lease(text, uuid),
  direct_apply_source_result(jsonb), direct_full_scan(text, text), direct_claim_application(),
  direct_log_tick(jsonb), direct_revision() to service_role;

create view direct_sources_view with (security_invoker = true) as
  select id, name, url, ats, enabled, status, grp, dou, last_checked, next_check, error, count, baseline, full_scan,
         (select count(*) from jsonb_object_keys(known))::int as tracked_count
  from direct_sources;
revoke all on direct_sources_view from anon, authenticated;
grant select on direct_sources_view to service_role;

create view direct_full_scan_progress with (security_invoker = true) as
  select coalesce(grp, 'main') as lane,
         count(*) filter (where full_scan is not null)::int as total,
         count(*) filter (where full_scan = 'pending')::int as pending,
         count(*) filter (where full_scan = 'ok')::int as ok,
         count(*) filter (where full_scan = 'error')::int as error,
         count(*) filter (where full_scan = 'skipped')::int as skipped
  from direct_sources
  group by coalesce(grp, 'main');
revoke all on direct_full_scan_progress from public, anon, authenticated;
grant select on direct_full_scan_progress to service_role;

insert into storage.buckets (id, name, public) values ('direct', 'direct', false) on conflict do nothing;
