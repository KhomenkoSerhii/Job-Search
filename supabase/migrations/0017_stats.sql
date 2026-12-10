-- «Статистика» dashboard, stage 1: daily counters. Days are Kyiv days.
-- direct_tick_daily sums the scan ticks per day and lane as they are logged (the tick log itself
-- keeps only the last 300 ticks). direct_stats_daily holds one snapshot of the counters per day,
-- refreshed every hour by pg_cron, so the last refresh of a day stands for that day.

create table if not exists direct_tick_daily (
  day date not null,
  lane text not null,
  ticks int not null default 0,
  checked int not null default 0,
  errors int not null default 0,
  new_jobs int not null default 0,
  duration_ms bigint not null default 0,
  primary key (day, lane)
);
create table if not exists direct_stats_daily (
  day date primary key,
  taken_at timestamptz not null,
  stats jsonb not null
);
alter table direct_tick_daily enable row level security;
alter table direct_stats_daily enable row level security;
revoke all on direct_tick_daily, direct_stats_daily from anon, authenticated;

create or replace function direct_kyiv_day(t timestamptz default now()) returns date
language sql stable set search_path = public, pg_temp as $$
  select (t at time zone 'Europe/Kyiv')::date
$$;

-- Same as 0001, plus the daily sums.
create or replace function direct_log_tick(p jsonb) returns void
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  insert into direct_tick_log (lane, checked, errors, new_jobs, duration_ms, note)
  values (p->>'lane', coalesce((p->>'checked')::int, 0), coalesce((p->>'errors')::int, 0),
          coalesce((p->>'newJobs')::int, 0), coalesce((p->>'durationMs')::int, 0), coalesce(p->>'note', ''));
  delete from direct_tick_log where id <= (select max(id) - 300 from direct_tick_log);
  insert into direct_tick_daily as d (day, lane, ticks, checked, errors, new_jobs, duration_ms)
  values (direct_kyiv_day(), p->>'lane', 1, coalesce((p->>'checked')::int, 0), coalesce((p->>'errors')::int, 0),
          coalesce((p->>'newJobs')::int, 0), coalesce((p->>'durationMs')::int, 0))
  on conflict (day, lane) do update set
    ticks = d.ticks + 1, checked = d.checked + excluded.checked, errors = d.errors + excluded.errors,
    new_jobs = d.new_jobs + excluded.new_jobs, duration_ms = d.duration_ms + excluded.duration_ms;
end $$;

-- The counters right now: companies, vacancies and the owner's work with them.
create or replace function direct_stats() returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'sources', (select jsonb_build_object(
      'total', count(*),
      'enabled', count(*) filter (where enabled),
      'ok', count(*) filter (where enabled and status = 'ok'),
      'error', count(*) filter (where enabled and status = 'error'),
      'pending', count(*) filter (where enabled and status = 'pending'),
      'startups', count(*) filter (where grp = 'startups'),
      'overdue', count(*) filter (where enabled and next_check < now() - interval '1 hour'),
      'active30d', (select count(distinct source_id) from direct_jobs where first_seen > now() - interval '30 days')
    ) from direct_sources),
    'jobs', (select jsonb_build_object(
      'open', count(*) filter (where not closed),
      'found1d', count(*) filter (where first_seen > now() - interval '1 day'),
      'found7d', count(*) filter (where first_seen > now() - interval '7 days'),
      'found30d', count(*) filter (where first_seen > now() - interval '30 days'),
      'matches', count(*) filter (where not closed and match_kind = 'match'),
      'matches1d', count(*) filter (where match_kind = 'match' and first_seen > now() - interval '1 day'),
      'matches7d', count(*) filter (where match_kind = 'match' and first_seen > now() - interval '7 days'),
      'reviews', count(*) filter (where not closed and match_kind = 'review'),
      'aiNative', count(*) filter (where not closed and stack @> array['AI-native']),
      'openToUa', count(*) filter (where not closed and match_kind = 'match' and open_to_ua),
      'viewed', count(*) filter (where viewed)
    ) from direct_jobs),
    'today', (select coalesce(jsonb_object_agg(lane, jsonb_build_object(
      'ticks', ticks, 'checked', checked, 'errors', errors, 'newJobs', new_jobs, 'durationMs', duration_ms)), '{}'::jsonb)
      from direct_tick_daily where day = direct_kyiv_day())
  )
$$;

-- Saves today's counters (pg_cron, every hour).
create or replace function direct_stats_snapshot() returns void
language sql security definer set search_path = public, pg_temp as $$
  insert into direct_stats_daily (day, taken_at, stats) values (direct_kyiv_day(), now(), direct_stats())
  on conflict (day) do update set taken_at = excluded.taken_at, stats = excluded.stats;
$$;

-- For GET /api/direct/stats: the counters now, plus the last p_days days of snapshots and tick sums.
create or replace function direct_stats_report(p_days int default 90) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object(
    'now', direct_stats(),
    'days', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'takenAt', taken_at, 'stats', stats) order by day)
      from direct_stats_daily where day > direct_kyiv_day() - least(greatest(p_days, 1), 366)), '[]'::jsonb),
    'ticks', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'lane', lane, 'ticks', ticks, 'checked', checked,
        'errors', errors, 'newJobs', new_jobs, 'durationMs', duration_ms) order by day, lane)
      from direct_tick_daily where day > direct_kyiv_day() - least(greatest(p_days, 1), 366)), '[]'::jsonb)
  )
$$;

revoke execute on function direct_stats(), direct_stats_snapshot(), direct_stats_report(int), direct_log_tick(jsonb)
  from public, anon, authenticated;
grant execute on function direct_stats(), direct_stats_snapshot(), direct_stats_report(int), direct_log_tick(jsonb)
  to service_role;
