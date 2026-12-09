-- One transaction, so now() is the same in every statement.
begin;
create or replace function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin if not coalesce(ok,false) then raise exception 'FAILED: %', label; end if; end $$;

-- A new visit starts now and is recorded under every key.
select pg_temp.check(direct_guest_start(array['ip:a','dev:a']) = now(), 'a new visit starts now');
select pg_temp.check((select count(*) from direct_guest_visits where key in ('ip:a','dev:a')) = 2, 'both keys recorded');

-- The same IP from another device, or the same device from another IP, gets the first start.
update direct_guest_visits set started_at = now() - interval '3 hours' where key in ('ip:a','dev:a');
select pg_temp.check(direct_guest_start(array['ip:a','dev:b']) = now() - interval '3 hours', 'same IP, other device: first start');
select pg_temp.check(direct_guest_start(array['ip:c','dev:a']) = now() - interval '3 hours', 'same device, other IP: first start');
select pg_temp.check(not exists (select 1 from direct_guest_visits where key in ('dev:b','ip:c')), 'a refused visit records nothing new');

-- After the window a new visit starts; rows older than 7 days go away.
update direct_guest_visits set started_at = now() - interval '25 hours' where key in ('ip:a','dev:a');
select pg_temp.check(direct_guest_start(array['ip:a','dev:a']) = now(), 'a day later: a new visit');
insert into direct_guest_visits values ('ip:old', now() - interval '8 days');
select direct_guest_start(array['dev:z']);
select pg_temp.check(not exists (select 1 from direct_guest_visits where key = 'ip:old'), 'old rows purged');
rollback;
