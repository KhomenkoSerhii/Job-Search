-- Feed: sort by the date the employer published the job, or by the date the scanner found it.

-- Sources store the date as text ("2026-11-18T12:19:08-05:00", "2026-10-26", "Nov 13, 2026"); null when unreadable.
create or replace function direct_published_at(p text) returns timestamptz
language plpgsql stable set search_path = public, pg_temp set timezone = 'UTC' set datestyle = 'ISO, MDY' as $$
begin
  return p::timestamptz;
exception when others then
  return null;
end $$;

-- Sorts by p_filter->>'sort': 'posted' uses the publish date (the found date when unknown), anything else the found date.
create or replace function direct_feed(p_filter jsonb, p_cursor jsonb, p_limit int) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with f as materialized (
    select k.*,
      case when p_filter->>'sort' = 'posted' then coalesce(k.posted_at, k.first_seen) else k.first_seen end as sort_at
    from (
      select j.*, direct_published_at(j.published) as posted_at
      from direct_jobs j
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
    ) k
  )
  select jsonb_build_object(
    'total', (select count(*) from f),
    'jobs', coalesce((
      select jsonb_agg(to_jsonb(x) - 'sort_at' order by x.sort_at desc, x.id desc) from (
        select id, source_id, company, title, url, apply_url, locations, published, posted_at, first_seen, sort_at,
               role, seniority, regions, open_to_ua, salary, stack, flags
        from f
        where p_cursor is null
           or (f.sort_at, f.id) < (
                (case when p_filter->>'sort' = 'posted' then coalesce(p_cursor->>'postedAt', p_cursor->>'firstSeen')
                      else p_cursor->>'firstSeen' end)::timestamptz,
                p_cursor->>'id')
        order by sort_at desc, id desc
        limit greatest(1, least(coalesce(p_limit, 50), 100))
      ) x), '[]'::jsonb));
$$;

revoke execute on function direct_published_at(text) from public, anon, authenticated;
grant execute on function direct_published_at(text) to service_role;
