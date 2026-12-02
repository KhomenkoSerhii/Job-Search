-- Inbox: "aiNative" lists only AI-native roles (tagged in stack by the classifier).
-- Same as 0011 otherwise; create or replace keeps the existing grants.
create or replace function direct_inbox(p_filter jsonb, p_cursor jsonb, p_limit int) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  with base as materialized (
    select k.*,
      case when p_filter->>'sort' = 'posted' then coalesce(k.posted_at, k.first_seen) else k.first_seen end as sort_at,
      k.wanted as in_matches,
      (k.role is not null and k.remote = 'remote') as in_engineering,
      (k.grp is not distinct from 'startups'
        and (k.wanted or (coalesce((p_filter->>'includeOther')::boolean, false)
                          and k.match_kind = 'skip' and k.role is not null))) as in_startups
    from (
      select j.*, s.grp, direct_published_at(j.published) as posted_at,
        (j.match_kind = 'match'
          or (coalesce((p_filter->>'includeReview')::boolean, false) and j.match_kind = 'review')) as wanted
      from direct_jobs j join direct_sources s on s.id = j.source_id
      where not j.closed
        and case coalesce(p_filter->>'show', 'new')
              when 'all' then true
              when 'viewed' then j.viewed
              else not j.viewed end
        and (not coalesce((p_filter->>'remoteOnly')::boolean, false) or j.remote = 'remote')
        and (not coalesce((p_filter->>'aiNative')::boolean, false) or 'AI-native' = any(j.stack))
        and (not coalesce((p_filter->>'hideFlagged')::boolean, false) or jsonb_array_length(j.flags) = 0)
        and (coalesce(p_filter->>'q', '') = ''
             or (j.title || ' ' || j.company || ' ' || array_to_string(j.stack, ' ')) ilike '%' || (p_filter->>'q') || '%')
        and (jsonb_array_length(coalesce(p_filter->'roles', '[]'::jsonb)) = 0
             or j.role in (select jsonb_array_elements_text(p_filter->'roles')))
        and (jsonb_array_length(coalesce(p_filter->'seniority', '[]'::jsonb)) = 0
             or j.seniority in (select jsonb_array_elements_text(p_filter->'seniority')))
        and (not coalesce((p_filter->>'openToUa')::boolean, false)
             or (j.open_to_ua is distinct from false and not j.flags @> '[{"kind":"location"}]'))
        and (not coalesce((p_filter->>'salary')::boolean, false) or j.salary is not null)
        and (jsonb_array_length(coalesce(p_filter->'stack', '[]'::jsonb)) = 0
             or j.stack && array(select jsonb_array_elements_text(p_filter->'stack')))
    ) k
  )
  select jsonb_build_object(
    'counts', (select jsonb_build_object(
      'matches', count(*) filter (where in_matches),
      'engineering', count(*) filter (where in_engineering),
      'startups', count(*) filter (where in_startups)) from base),
    'jobs', coalesce((
      select jsonb_agg(to_jsonb(x) - 'sort_at' order by x.sort_at desc, x.id desc) from (
        select id, source_id, company, title, url, apply_url, locations, remote, published, posted_at, first_seen, sort_at,
               viewed, match_kind, role, seniority, regions, open_to_ua, salary, stack, flags
        from base
        where case p_filter->>'segment'
                when 'matches' then in_matches
                when 'engineering' then in_engineering
                when 'startups' then in_startups
                else false end
          and (p_cursor is null
               or (sort_at, id) < (
                    (case when p_filter->>'sort' = 'posted' then coalesce(p_cursor->>'postedAt', p_cursor->>'firstSeen')
                          else p_cursor->>'firstSeen' end)::timestamptz,
                    p_cursor->>'id'))
        order by sort_at desc, id desc
        limit greatest(1, least(coalesce(p_limit, 50), 100))
      ) x), '[]'::jsonb));
$$;
