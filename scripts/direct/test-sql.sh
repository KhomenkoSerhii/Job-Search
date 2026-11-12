#!/usr/bin/env bash
# Applies supabase/migrations/0001_direct.sql to a throwaway local Postgres and runs supabase/tests/direct.sql.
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
"${PSQL[@]}" -f "$ROOT/supabase/migrations/0001_direct.sql"
"${PSQL[@]}" -f "$ROOT/supabase/tests/direct.sql"
echo "SQL tests passed"
