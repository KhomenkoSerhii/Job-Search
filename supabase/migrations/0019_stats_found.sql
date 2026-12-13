-- «Статистика», stage 3: vacancies found per Kyiv day and source kind, for the charts.
-- Taken from direct_jobs.first_seen, so the history goes back as far as the jobs do. The daily purge
-- (0005) deletes only closed unviewed non-matches 14 days after they close: matches and reviews are
-- never lost, older days may miss some closed non-matches.

-- Where a source's vacancies come from: the startups catalog, DOU, a hosted ATS, or the company's own site.
create or replace function direct_source_kind(p_grp text, p_url text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select case
    when p_grp = 'startups' then 'startups'
    when substring(lower(p_url) from '^https?://([^/:]+)') ~ '(^|\.)dou\.ua$' then 'dou'
    when substring(lower(p_url) from '^https?://([^/:]+)') ~
      '(^|\.)(ashbyhq\.com|greenhouse\.io|lever\.co|workable\.com|smartrecruiters\.com|recruitee\.com|bamboohr\.com|teamtailor\.com|personio\.(de|com)|breezy\.hr|jobvite\.com|myworkdayjobs\.com|applytojob\.com|pinpointhq\.com|rippling\.com|workatastartup\.com|eightfold\.ai)$'
      then 'ats'
    else 'sites'
  end
$$;

-- Same as 0017, plus 'found': [{day, kind, jobs, matches}] by the job's first_seen day.
create or replace function direct_stats_report(p_days int default 90) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with w as (select direct_kyiv_day() - least(greatest(p_days, 1), 366) as after)
  select jsonb_build_object(
    'now', direct_stats(),
    'days', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'takenAt', taken_at, 'stats', stats) order by day)
      from direct_stats_daily, w where day > w.after), '[]'::jsonb),
    'ticks', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'lane', lane, 'ticks', ticks, 'checked', checked,
        'errors', errors, 'newJobs', new_jobs, 'durationMs', duration_ms) order by day, lane)
      from direct_tick_daily, w where day > w.after), '[]'::jsonb),
    'found', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'kind', kind, 'jobs', jobs, 'matches', matches) order by day, kind)
      from (
        select direct_kyiv_day(j.first_seen) as day, direct_source_kind(s.grp, j.url) as kind,
               count(*) as jobs, count(*) filter (where j.match_kind = 'match') as matches
          from direct_jobs j join direct_sources s on s.id = j.source_id, w
         where j.first_seen >= (w.after + 1)::timestamp at time zone 'Europe/Kyiv'
         group by 1, 2
      ) f), '[]'::jsonb)
  )
$$;

revoke execute on function direct_stats_report(int), direct_source_kind(text, text) from public, anon, authenticated;
grant execute on function direct_stats_report(int), direct_source_kind(text, text) to service_role;
