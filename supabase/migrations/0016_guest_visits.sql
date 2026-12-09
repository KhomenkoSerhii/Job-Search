-- Guest access: one 10-minute visit a day per IP address and per device (src/lib/direct/guest.ts).
-- Keys are HMAC hashes made by the app ("ip:<hash>", "dev:<hash>"); no raw IP address is stored.
-- Rows older than 7 days are deleted on every call.
create table if not exists direct_guest_visits (
  key text primary key,
  started_at timestamptz not null
);
alter table direct_guest_visits enable row level security;
revoke all on direct_guest_visits from anon, authenticated;

-- When the guest visit of these keys started: the earliest start within p_every, or now() for a
-- new visit, which is then recorded under every key. The app lets the guest in while
-- started + 10 min is still ahead.
create or replace function direct_guest_start(p_keys text[], p_every interval default interval '24 hours')
returns timestamptz
language plpgsql security definer set search_path = public, pg_temp as $$
declare
  started timestamptz;
begin
  delete from direct_guest_visits where started_at < now() - interval '7 days';
  select min(started_at) into started from direct_guest_visits
    where key = any(p_keys) and started_at > now() - p_every;
  if started is null then
    started := now();
    insert into direct_guest_visits(key, started_at)
      select k, started from unnest(p_keys) as k
      on conflict (key) do update set started_at = excluded.started_at;
  end if;
  return started;
end $$;
revoke execute on function direct_guest_start(text[], interval) from public, anon, authenticated;
grant execute on function direct_guest_start(text[], interval) to service_role;
