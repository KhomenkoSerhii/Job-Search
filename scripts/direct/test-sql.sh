#!/usr/bin/env bash
# Applies the Direct migrations (except the pg_cron ones) to a throwaway local Postgres and runs supabase/tests/*.sql.
set -euo pipefail
export LC_ALL=C
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
TMP="$(mktemp -d)"
PORT=54329
trap 'pg_ctl -D "$TMP/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
initdb -D "$TMP/data" -A trust -U postgres -E UTF8 --locale=C >/dev/null
pg_ctl -D "$TMP/data" -o "-p $PORT -k $TMP" -l "$TMP/log" start >/dev/null
PSQL=(psql -h "$TMP" -p "$PORT" -U postgres -v ON_ERROR_STOP=1 -q)
# Stubs for what Supabase provides: roles and the storage schema.
"${PSQL[@]}" <<'SQL'
create role anon nologin; create role authenticated nologin; create role service_role nologin bypassrls;
create schema storage;
create table storage.buckets (id text primary key, name text, public boolean default false);
SQL
# 0001 already includes the 0003 and 0004 changes (it is the fresh-install schema). 0002, 0006, 0014, 0015 and 0018 schedule pg_cron jobs, which only exist on Supabase.
for migration in 0001_direct 0005_feed 0008_inbox 0009_feed_sort 0010_inbox_sort 0011_inbox_views 0012_inbox_ai_native 0013_inbox_score 0016_guest_visits 0017_stats 0019_stats_found; do
  "${PSQL[@]}" -f "$ROOT/supabase/migrations/$migration.sql"
done
"${PSQL[@]}" -f "$ROOT/supabase/tests/direct.sql"
"${PSQL[@]}" -f "$ROOT/supabase/tests/feed.sql"
"${PSQL[@]}" -f "$ROOT/supabase/tests/inbox.sql"
"${PSQL[@]}" -f "$ROOT/supabase/tests/feed_sort.sql"
"${PSQL[@]}" -f "$ROOT/supabase/tests/guest.sql"
"${PSQL[@]}" -f "$ROOT/supabase/tests/stats.sql"
# Data migrations run after the schema tests, which count their own seeded sources. Applied twice: must be idempotent.
"${PSQL[@]}" -f "$ROOT/supabase/migrations/0007_dou_categories.sql"
"${PSQL[@]}" -f "$ROOT/supabase/migrations/0007_dou_categories.sql"
"${PSQL[@]}" -c "do \$\$ begin if (select count(*) from direct_sources where url like 'https://jobs.dou.ua/vacancies/feeds/?category=%') <> 4 then raise exception 'FAILED: 0007 inserts 4 DOU category sources once'; end if; end \$\$;"
echo "SQL tests passed"
