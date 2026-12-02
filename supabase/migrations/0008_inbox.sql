-- Inbox: one paginated vacancy list over three segments, with a count for each segment.
-- The common filters apply to the counts too, so a segment's number is the length of its list.
create or replace function direct_inbox(p_filter jsonb, p_cursor jsonb, p_limit int) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with base as (
    select j.*,
      (j.match_kind = 'match'
        or (coalesce((p_filter->>'includeReview')::boolean, false) and j.match_kind = 'review')) as in_matches,
      (j.role is not null and j.remote = 'remote') as in_engineering,
      (s.grp is not distinct from 'startups'
        and (j.match_kind in ('match', 'review') or j.role is not null)) as in_startups
    from direct_jobs j join direct_sources s on s.id = j.source_id
    where not j.closed
      and (coalesce((p_filter->>'viewed')::boolean, false) or not j.viewed)
      and (not coalesce((p_filter->>'remoteOnly')::boolean, false) or j.remote = 'remote')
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
    'counts', (select jsonb_build_object(
      'matches', count(*) filter (where in_matches),
      'engineering', count(*) filter (where in_engineering),
      'startups', count(*) filter (where in_startups)) from base),
    'jobs', coalesce((
      select jsonb_agg(to_jsonb(x) order by x.first_seen desc, x.id desc) from (
        select id, source_id, company, title, url, apply_url, locations, remote, published, first_seen,
               viewed, match_kind, role, seniority, regions, open_to_ua, salary, stack, flags
        from base
        where case p_filter->>'segment'
                when 'matches' then in_matches
                when 'engineering' then in_engineering
                when 'startups' then in_startups
                else false end
          and (p_cursor is null
               or (first_seen, id) < ((p_cursor->>'firstSeen')::timestamptz, p_cursor->>'id'))
        order by first_seen desc, id desc
        limit greatest(1, least(coalesce(p_limit, 50), 100))
      ) x), '[]'::jsonb));
$$;

revoke execute on function direct_inbox(jsonb, jsonb, int) from public, anon, authenticated;
grant execute on function direct_inbox(jsonb, jsonb, int) to service_role;
