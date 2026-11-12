-- Per-lane full-scan progress for the snapshot.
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
