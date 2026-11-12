# Direct monitor on Vercel + Supabase — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** DIRECT WATCH runs on the deployed Vercel app with state in Supabase, scanned every 10 minutes by Supabase pg_cron, with no local process required except the optional auto-apply worker.

**Architecture:** Postgres tables replace `.direct/state.json`; multi-row atomic changes are SQL functions called over RPC. `src/lib/direct/db.ts` is the only module that talks to Supabase. `scan-core.ts` holds pure scan logic, `monitor.ts` orchestrates a time-budgeted tick per lane. Route handlers authenticate the owner with an HMAC cookie, the cron with a bearer secret and the local worker with a bearer token.

**Tech Stack:** Next.js 16.2 (route handlers, `src/proxy.ts`), React 19, TypeScript, `@supabase/supabase-js` 2.x, Postgres 15+ (Supabase) with `pg_cron` + `pg_net`, vitest 4, Playwright (local worker only), GitHub Actions.

**Spec:** `docs/superpowers/specs/2026-11-12-direct-vercel-supabase-design.md` — read it before starting any task.

## Global Constraints

- Next.js in this repo has breaking changes vs. training data. Before writing a route handler or touching `src/proxy.ts`, read the relevant guide in `node_modules/next/dist/docs/` (route handlers, cookies, proxy). Heed deprecation notices.
- Vercel Hobby: `/api/direct/tick` `maxDuration = 120`; tick stops starting new sources after 80 s; ≤ 40 sources per lane per tick; concurrency 6; per-source deadline 25 s.
- Recheck: ATS and startup sources every `settings.intervalMinutes` (default 30, allowed 10..1440); HTML/DOU sources every 720 min; errors: parser/missing 24 h, other 1 h.
- `src/lib/direct/db.ts` and everything it imports use relative imports with explicit `.ts` extensions, no `@/` alias, no `server-only`, so plain Node 25 scripts can import it via type stripping (pattern already used by `src/lib/direct/mcp.ts` + `scripts/direct-mcp.mjs`).
- No client component imports `db.ts`, `monitor.ts` or `auth.ts`. The service key is never `NEXT_PUBLIC_`.
- User-facing strings stay Ukrainian, matching existing copy. Code comments English.
- Code style: follow the existing dense style of `src/lib/direct/*` only where you edit existing lines; new files use normal readable formatting (one statement per line).
- Do **not** run the whole test suite after every step. Run only the test file you are working on. The full pass (`npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build`) happens once in Task 12.
- Commit after each task with a short imperative message and the trailer `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` (the executing model may substitute its own name).
- Branch: `feat/direct-monitor` (current). Do not push.

## File Structure

| File | Status | Responsibility |
|---|---|---|
| `supabase/migrations/0001_direct.sql` | create | tables, indexes, RLS, revision triggers, RPC functions, storage bucket |
| `supabase/migrations/0002_cron.sql` | create | pg_cron job calling the tick via pg_net, URL/secret from Vault |
| `supabase/tests/direct.sql` | create | SQL assertions for RPC functions |
| `scripts/direct/test-sql.sh` | create | spins a throwaway local Postgres 16, stubs Supabase roles/schemas, applies 0001, runs tests |
| `src/lib/direct/ids.ts` | create | `idFor`, `canonical`, `atsUrl` (moved from `store.ts`) |
| `src/lib/direct/types.ts` | modify | add `SourceScanState`, `LaneRow`, `SourceResultPayload`, `DirectSnapshot`, `TickLogEntry`, `DirectMeta` |
| `src/lib/direct/scan-core.ts` | create | pure: `applyResult`, `nextCheckFor`, `selectDue` ordering helper, `snapshotSort` |
| `src/lib/direct/db.ts` | create | Supabase client + repository |
| `src/lib/direct/monitor.ts` | rewrite | `tick`, `runLane`, `scanSource`, `fullScanAction`, `claim`, `enqueue` via db |
| `src/lib/direct/auth.ts` | create | owner cookie sign/verify, bearer checks |
| `src/lib/direct/store.ts` | delete | (fs store; pure helpers moved to `ids.ts`) |
| `src/lib/direct/startups-refresh.ts` | modify | stale threshold 40 min |
| `src/app/api/direct/route.ts` | rewrite | owner + worker actions over db |
| `src/app/api/direct/tick/route.ts` | create | cron/owner tick |
| `src/app/api/direct/login/route.ts` | create | login/logout |
| `src/proxy.ts` | modify | skip Basic auth for `/api/direct` |
| `src/components/direct/useDirectData.ts` | create | revision polling, snapshot load, 401 handling, `action()` |
| `src/components/direct/DirectLogin.tsx` | create | owner login form |
| `src/components/direct/TickLog.tsx` | create | last ticks + next expected tick |
| `src/components/direct/DirectTab.tsx` | modify | use hook, monitoring toggle, tick log, owner tick pump |
| `src/components/direct/StartupsTab.tsx` | modify | use hook |
| `src/components/direct/DirectJobCards.tsx` | modify | lazy-load description on open |
| `scripts/direct-worker.mjs` | rewrite | claim/result against production with worker token |
| `scripts/direct-mcp.mjs` | modify | read/write via `db.ts` |
| `src/lib/direct/mcp.ts` | keep | pure functions over a `DirectState`-shaped object (fed by `db.loadStateForMcp()`) |
| `research/startups/collect.mjs` | modify | `--supabase` mode |
| `.github/workflows/startups-refresh.yml` | create | dispatch + weekly run |
| `scripts/direct/migrate-to-supabase.mjs` | create | one-off import of `.direct/` |
| `next.config.ts` | modify | exclude `research/**` from tracing |
| `.env.example`, `README.md`, `docs/direct-monitoring.md` | modify | env + setup + behaviour docs |

---

### Task 1: SQL schema, RPC functions and local SQL test harness

**Model:** Sonnet. **Files:** create `supabase/migrations/0001_direct.sql`, `supabase/tests/direct.sql`, `scripts/direct/test-sql.sh`.

**Interfaces — Produces** (exact SQL names used by `db.ts` in Task 4):
- tables `direct_sources`, `direct_jobs`, `direct_applications`, `direct_settings`, `direct_lanes`, `direct_tick_log`, `direct_revision`
- `direct_claim_lease(p_lane text, p_lease uuid, p_seconds int) returns boolean`
- `direct_release_lease(p_lane text, p_lease uuid) returns void`
- `direct_apply_source_result(p jsonb) returns void`
- `direct_full_scan(p_lane text, p_action text) returns void`
- `direct_claim_application() returns jsonb` (null when nothing to claim)
- `direct_log_tick(p jsonb) returns void`

- [ ] **Step 1: Write `scripts/direct/test-sql.sh`**

```bash
#!/usr/bin/env bash
# Applies supabase/migrations/0001_direct.sql to a throwaway local Postgres and runs supabase/tests/direct.sql.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
TMP="$(mktemp -d)"
PORT=54329
trap 'pg_ctl -D "$TMP/data" -m immediate stop >/dev/null 2>&1 || true; rm -rf "$TMP"' EXIT
initdb -D "$TMP/data" -A trust -U postgres >/dev/null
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
```

`chmod +x scripts/direct/test-sql.sh`.

- [ ] **Step 2: Write the failing SQL tests `supabase/tests/direct.sql`**

Each block raises on failure (`ON_ERROR_STOP=1` aborts the script). Use this helper and these cases:

```sql
create or replace function pg_temp.check(ok boolean, label text) returns void language plpgsql as $$
begin if not coalesce(ok,false) then raise exception 'FAILED: %', label; end if; end $$;

-- seed
insert into direct_sources(id,name,url,ats,enabled,status,grp,known) values
 ('s1','Example','https://example.com','lever:example',true,'pending',null,'{}'),
 ('s2','Startup','https://jobs.ashbyhq.com/st','ashby:st',true,'pending','startups','{}');

-- settings singleton and lanes exist after migration
select pg_temp.check((select count(*) from direct_settings)=1,'settings singleton');
select pg_temp.check((select count(*) from direct_lanes)=2,'two lanes');
select pg_temp.check((select (settings->>'intervalMinutes')::int from direct_settings)=30,'default interval 30');

-- revision bumps on writes
do $$ declare r0 bigint; begin
 select value into r0 from direct_revision;
 update direct_sources set name='Example Co' where id='s1';
 perform pg_temp.check((select value from direct_revision)>r0,'revision bump');
end $$;

-- lease: first claim wins, second loses, own re-claim ok, release frees it
select pg_temp.check(direct_claim_lease('main','00000000-0000-0000-0000-000000000001',150),'claim 1');
select pg_temp.check(not direct_claim_lease('main','00000000-0000-0000-0000-000000000002',150),'claim 2 blocked');
select pg_temp.check(direct_claim_lease('main','00000000-0000-0000-0000-000000000001',150),'own reclaim');
select direct_release_lease('main','00000000-0000-0000-0000-000000000001');
select pg_temp.check(direct_claim_lease('main','00000000-0000-0000-0000-000000000002',150),'claim after release');
select direct_release_lease('main','00000000-0000-0000-0000-000000000002');

-- apply result: upsert job, set source fields, queue application
select direct_apply_source_result('{
 "source":{"id":"s1","status":"ok","error":null,"lastChecked":"2026-11-12T10:00:00Z","nextCheck":"2026-11-12T10:30:00Z","count":1,"ats":"lever:example","url":"https://example.com","baseline":true,"known":{"j1":"fp1"},"fullScan":null},
 "upsert":[{"id":"j1","sourceId":"s1","company":"Example","title":"Frontend","url":"https://example.com/j1","applyUrl":"https://example.com/j1/apply","description":"React","locations":["Remote"],"remote":"remote","published":null,"firstSeen":"2026-11-12T10:00:00Z","lastSeen":"2026-11-12T10:00:00Z","updatedAt":"2026-11-12T10:00:00Z","isNew":true,"closed":false,"viewed":false,"match":{"kind":"match","score":9,"technologies":[],"evidence":[],"reason":""}}],
 "close":[],
 "queue":["j1"],
 "lane":"main",
 "lastScan":"2026-11-12T10:00:00Z"
}'::jsonb);
select pg_temp.check((select match_kind from direct_jobs where id='j1')='match','job upserted with match_kind');
select pg_temp.check((select status from direct_sources where id='s1')='ok','source updated');
select pg_temp.check((select count(*) from direct_applications where job_id='j1' and status='queued')=1,'application queued');
-- queue is idempotent
select direct_apply_source_result('{"source":{"id":"s1","status":"ok","error":null,"lastChecked":"2026-11-12T10:10:00Z","nextCheck":"2026-11-12T10:40:00Z","count":1,"ats":"lever:example","url":"https://example.com","baseline":true,"known":{"j1":"fp1"},"fullScan":null},"upsert":[],"close":["j1"],"queue":["j1"],"lane":"main","lastScan":null}'::jsonb);
select pg_temp.check((select count(*) from direct_applications where job_id='j1')=1,'no duplicate application');
select pg_temp.check((select closed from direct_jobs where id='j1'),'job closed');

-- full scan start: autoApply off, lane jobs without applications and not viewed deleted, baselines reset, sources pending
update direct_settings set settings = settings || '{"autoApply":true}';
insert into direct_jobs(id,source_id,company,title,url,apply_url,description,locations,remote,first_seen,last_seen,updated_at,is_new,closed,viewed,match,match_kind)
 values ('j2','s1','Example','Old','https://example.com/j2','','', '{}','unknown',now(),now(),now(),false,false,false,'{"kind":"review","score":1}','review'),
        ('j3','s1','Example','Seen','https://example.com/j3','','', '{}','unknown',now(),now(),now(),false,false,true,'{"kind":"review","score":1}','review'),
        ('j4','s2','Startup','Keep','https://jobs.ashbyhq.com/st/j4','','', '{}','unknown',now(),now(),now(),false,false,false,'{"kind":"review","score":1}','review');
select direct_full_scan('main','start');
select pg_temp.check((select (settings->>'autoApply')::boolean from direct_settings)=false,'autoApply off');
select pg_temp.check(not exists(select 1 from direct_jobs where id='j2'),'stale main job deleted');
select pg_temp.check(exists(select 1 from direct_jobs where id='j1'),'job with application kept');
select pg_temp.check(exists(select 1 from direct_jobs where id='j3'),'viewed job kept');
select pg_temp.check(exists(select 1 from direct_jobs where id='j4'),'startup job untouched');
select pg_temp.check((select full_scan from direct_sources where id='s1')='pending' and (select known from direct_sources where id='s1')='{}'::jsonb and not (select baseline from direct_sources where id='s1'),'main source reset');
select pg_temp.check((select full_scan from direct_sources where id='s2') is null,'startup source untouched');
select pg_temp.check((select full_scan->>'status' from direct_lanes where lane='main')='running','lane running');
do $$ begin perform direct_full_scan('main','start'); raise exception 'should have failed'; exception when others then
 if sqlerrm='should have failed' then raise; end if; end $$;
select direct_full_scan('main','pause');
select pg_temp.check((select full_scan->>'status' from direct_lanes where lane='main')='paused','paused');
select direct_full_scan('main','resume');
-- completing the last pending source finishes the scan
select direct_apply_source_result('{"source":{"id":"s1","status":"ok","error":null,"lastChecked":"2026-11-12T11:00:00Z","nextCheck":"2026-11-12T11:30:00Z","count":0,"ats":"lever:example","url":"https://example.com","baseline":true,"known":{},"fullScan":"ok"},"upsert":[],"close":[],"queue":[],"lane":"main","lastScan":"2026-11-12T11:00:00Z"}'::jsonb);
select pg_temp.check((select full_scan->>'status' from direct_lanes where lane='main')='completed','scan completed');
select pg_temp.check((select full_scan->>'finishedAt' from direct_lanes where lane='main') is not null,'finishedAt set');

-- claim application: blocked without autoApply / CV, then claims once
select pg_temp.check(direct_claim_application() is null,'no claim while autoApply off');
update direct_settings set settings = settings || '{"autoApply":true}', candidate='{"name":"A","email":"a@b.c","phone":"","linkedin":"","github":"","location":""}', resume_name='cv.pdf';
update direct_jobs set closed=false, last_seen=now(), match_kind='match' where id='j1';
update direct_applications set status='queued' where job_id='j1';
select pg_temp.check((direct_claim_application()->'application'->>'status')='processing','claimed');
select pg_temp.check(direct_claim_application() is null,'claims once');

-- tick log keeps last 300
select direct_log_tick(jsonb_build_object('lane','main','checked',1,'errors',0,'newJobs',0,'durationMs',10,'note','')) from generate_series(1,305);
select pg_temp.check((select count(*) from direct_tick_log)=300,'tick log trimmed');

-- RLS: anon sees nothing
set role anon;
do $$ begin perform 1 from direct_jobs; raise exception 'anon read allowed'; exception when insufficient_privilege then null; end $$;
reset role;
```

- [ ] **Step 3: Run it to verify it fails**

Run: `scripts/direct/test-sql.sh`
Expected: FAIL — `0001_direct.sql` does not exist.

- [ ] **Step 4: Write `supabase/migrations/0001_direct.sql`**

Requirements (all must hold; tests above check most of them):

```sql
create table direct_sources (
  id text primary key, name text not null, url text not null, ats text,
  enabled boolean not null default true,
  status text not null default 'pending' check (status in ('pending','ok','error','unsupported')),
  grp text check (grp is null or grp = 'startups'),
  dou text not null default '',
  last_checked timestamptz, next_check timestamptz, error text, count int,
  baseline boolean not null default false,
  known jsonb not null default '{}'::jsonb,
  full_scan text check (full_scan is null or full_scan in ('pending','ok','error','skipped'))
);
create index direct_sources_due on direct_sources (coalesce(grp,'main'), enabled, next_check nulls first);
create index direct_sources_full on direct_sources (coalesce(grp,'main'), full_scan) where full_scan = 'pending';

create table direct_jobs (
  id text primary key,
  source_id text not null references direct_sources(id) on delete cascade,
  company text not null, title text not null, url text not null, apply_url text not null default '',
  description text not null default '', locations text[] not null default '{}',
  remote text not null default 'unknown', published text,
  first_seen timestamptz not null, last_seen timestamptz not null, updated_at timestamptz not null,
  is_new boolean not null default false, closed boolean not null default false, viewed boolean not null default false,
  match jsonb not null, match_kind text not null
);
create index direct_jobs_source on direct_jobs(source_id);
create index direct_jobs_feed on direct_jobs(match_kind, closed);

create table direct_applications (
  id text primary key,
  job_id text not null unique references direct_jobs(id) on delete cascade,
  dispatch boolean not null default true,
  status text not null check (status in ('queued','processing','needs_input','ready','submitting','submitted','uncertain','cancelled')),
  created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
  message text not null default '', fields text[], answers jsonb not null default '{}'::jsonb, proof text
);

create table direct_settings (
  id int primary key default 1 check (id = 1),
  settings jsonb not null default '{"monitoring":true,"autoApply":false,"intervalMinutes":30,"dailyLimit":10}'::jsonb,
  candidate jsonb not null default '{"name":"","email":"","phone":"","linkedin":"","github":"","location":""}'::jsonb,
  resume_name text not null default '',
  worker_heartbeat timestamptz, worker_mode text, last_scan timestamptz,
  startups_refresh jsonb, total_catalog int not null default 0
);
insert into direct_settings default values;

create table direct_lanes (
  lane text primary key check (lane in ('main','startups')),
  lease_id uuid, lease_until timestamptz, full_scan jsonb
);
insert into direct_lanes(lane) values ('main'),('startups');

create table direct_tick_log (
  id bigserial primary key, at timestamptz not null default now(), lane text not null,
  checked int not null default 0, errors int not null default 0, new_jobs int not null default 0,
  duration_ms int not null default 0, note text not null default ''
);

create table direct_revision (id int primary key default 1 check (id = 1), value bigint not null default 0);
insert into direct_revision default values;
```

Then:
- `direct_bump_revision()` trigger function (`update direct_revision set value = value + 1 where id = 1; return null;`) attached `after insert or update or delete ... for each statement` to `direct_sources`, `direct_jobs`, `direct_applications`, `direct_settings`, `direct_lanes`.
- `alter table ... enable row level security` on all seven tables; no policies. `revoke all on all tables in schema public from anon, authenticated;`
- RPC functions, each `language plpgsql security definer set search_path = public`, then `revoke execute on function ... from public, anon, authenticated; grant execute ... to service_role;`:
  - `direct_claim_lease(p_lane, p_lease, p_seconds)`: `update direct_lanes set lease_id=p_lease, lease_until=now()+make_interval(secs=>p_seconds) where lane=p_lane and (lease_until is null or lease_until < now() or lease_id = p_lease) returning true` → `found`.
  - `direct_release_lease(p_lane, p_lease)`: clears `lease_id, lease_until` where `lane=p_lane and lease_id=p_lease`.
  - `direct_apply_source_result(p jsonb)`: in this order:
    1. `update direct_sources` from `p->'source'` (keys `status,error,lastChecked,nextCheck,count,ats,url,baseline,known,fullScan`; `fullScan` only overwrites when the key is present and not null — use `coalesce(p->'source'->>'fullScan', full_scan)`).
    2. `insert into direct_jobs ... select from jsonb_to_recordset(p->'upsert')` with camelCase → snake_case mapping, `match_kind = match->>'kind'`, `on conflict (id) do update set` every column except `id` and `first_seen`.
    3. `update direct_jobs set closed = true where id in (select jsonb_array_elements_text(p->'close'))`.
    4. `insert into direct_applications(id, job_id, dispatch, status, message) select 'app-'||j, j, true, 'queued', 'У черзі на перевірку форми' from jsonb_array_elements_text(p->'queue') j on conflict (job_id) do nothing`. (Application id format: the TS side previously used `idFor('application:'+jobId)`; SQL cannot compute that sha256 slice identically without pgcrypto, so ids become `'app-'||job_id`. The migration script keeps old ids for existing rows.)
    5. If `p->>'lastScan'` not null: `update direct_settings set last_scan = (p->>'lastScan')::timestamptz`.
    6. If the lane's `full_scan->>'status' = 'running'` and no source of that lane (`coalesce(grp,'main') = p->>'lane'`) has `full_scan = 'pending'`: set lane `full_scan = full_scan || jsonb_build_object('status','completed','finishedAt', now())`.
  - `direct_full_scan(p_lane, p_action)`:
    - `start`: raise `'Обхід уже є — продовж його'` if lane `full_scan` exists and status ≠ `completed`. Set `settings.autoApply=false`. Delete lane jobs (`source_id` in lane sources) with no application and `viewed = false`. For lane sources: `known='{}'`, `baseline=false`, `count=0`, `full_scan = case when enabled then 'pending' else null end`. Lane `full_scan = {id: gen_random_uuid(), status: (any pending ? 'running' : 'completed'), startedAt: now()}`.
    - `pause`/`resume`: raise `'Немає активного обходу'` when missing or completed; set status `paused`/`running`.
  - `direct_claim_application()` returns `jsonb` — port of `claim()` in `src/lib/direct/monitor.ts:100-115`:
    - return null unless `settings.autoApply` and no lane has `full_scan->>'status'='running'`;
    - set `worker_heartbeat = now()`;
    - stale `processing`/`submitting` older than 2 min → `needs_input` / `uncertain` with message `'Worker перервався. Перевір результат перед повторною дією.'`;
    - stop if today's (`updated_at::date = current_date`) `submitted|submitting|uncertain` count ≥ `settings.dailyLimit`;
    - stop if candidate `name`/`email` empty or `resume_name = ''`;
    - take the oldest `queued` (`order by created_at limit 1 for update skip locked`); if its job is missing/closed or (`match_kind <> 'match'` and `dispatch`) → `cancelled`, message `'Вакансія закрита'`, return null;
    - if job `last_seen < now() - interval '30 minutes'` → set its source `next_check = null`, return null;
    - else set `processing`, `updated_at = now()`, return `jsonb_build_object('application', <row as camelCase json>, 'job', <job as camelCase json>, 'candidate', candidate || jsonb_build_object('resumeName', resume_name))`.
  - `direct_log_tick(p jsonb)`: insert from keys `lane, checked, errors, newJobs, durationMs, note`; then `delete from direct_tick_log where id <= (select max(id) - 300 from direct_tick_log)`.
- Storage bucket: `insert into storage.buckets(id, name, public) values ('direct','direct',false) on conflict do nothing;`
- Required extension for `gen_random_uuid()` is built into PG 13+; do not create extensions in 0001.

- [ ] **Step 5: Run it to verify it passes**

Run: `scripts/direct/test-sql.sh`
Expected: `SQL tests passed`

- [ ] **Step 6: Commit** — `git add supabase scripts/direct/test-sql.sh && git commit -m "Add Supabase schema and RPC functions for Direct"`

---

### Task 2: Pure scan core and shared types

**Model:** Sonnet. **Files:** create `src/lib/direct/ids.ts`, `src/lib/direct/scan-core.ts`, `src/lib/direct/__tests__/scan-core.test.ts`; modify `src/lib/direct/types.ts`.

**Interfaces — Produces:**

```ts
// ids.ts (moved verbatim from store.ts; store.ts re-exports them until Task 5 deletes it)
export const idFor: (value: string) => string;
export const canonical: (value: string) => string;
export const atsUrl: (ats: string) => string;

// types.ts additions
export type SourceScanState = "pending" | "ok" | "error" | "skipped";
export type ScanSource = Omit<DirectSource, "known"> & { known: Record<string, string>; fullScan?: SourceScanState | null };
export interface FullScanMeta { id: string; status: "running" | "paused" | "completed"; startedAt: string; finishedAt?: string }
export interface LaneRow { lane: Lane; leaseId: string | null; leaseUntil: string | null; fullScan: FullScanMeta | null }
export type OldJob = Pick<DirectJob, "id" | "firstSeen" | "updatedAt" | "isNew" | "viewed">;
export interface SourceResultPayload {
  lane: Lane;
  lastScan: string | null;
  source: { id: string; status: DirectSource["status"]; error: string | null; lastChecked: string; nextCheck: string | null;
            count: number | null; ats: string | null; url: string; baseline: boolean; known: Record<string, string>; fullScan: SourceScanState | null };
  upsert: DirectJob[];
  close: string[];
  queue: string[];
}
export interface TickLogEntry { at?: string; lane: Lane; checked: number; errors: number; newJobs: number; durationMs: number; note: string }
export interface DirectSettingsRow { settings: DirectState["settings"]; candidate: Candidate; workerHeartbeat: string | null; workerMode: string | null;
  lastScan: string | null; startupsRefresh: DirectState["startupsRefresh"] | null; totalCatalog: number }
export type SnapshotJob = Omit<DirectJob, "description">;
export interface DirectSnapshot extends DirectSettingsRow {
  sources: (Omit<DirectSource, "known"> & { trackedCount: number })[];
  jobs: SnapshotJob[]; applications: Application[];
  lanes: Record<Lane, FullScanMeta | null>;
  ticks: TickLogEntry[]; revision: number;
}

// scan-core.ts
export const HTML_RECHECK_MINUTES = 720;
export const STARTUP_RECHECK_MINUTES = 60;
export function nextCheckFor(src: Pick<ScanSource, "ats" | "group">, intervalMinutes: number, recheckMinutes: number | undefined, now: number): string;
export function errorNextCheck(error: string, now: number): string;
export function applyResult(input: {
  lane: Lane; source: ScanSource; old: OldJob[]; result: PromiseSettledResult<SourceResult | null>;
  settings: DirectState["settings"]; fullScanRunning: boolean; queueApplications: boolean; hasApplication: (jobId: string) => boolean;
  now: number; manual: boolean;
}): { payload: SourceResultPayload; newJobs: number };
export function sortSnapshotJobs<T extends SnapshotJob>(jobs: T[]): T[];
```

Behaviour of `applyResult` — a port of the per-source body of `runScan` in `src/lib/direct/monitor.ts:53-73` (read it first):
- `result` fulfilled with `null` (source disabled mid-scan): `payload.source` keeps the current values; `fullScan = fullScanRunning ? 'skipped' : source.fullScan ?? null`; no upsert/close/queue.
- rejected: `status='error'`, `error` = message sliced to 300, `nextCheck = errorNextCheck(error, now)` (24 h when `sourceIssue(error)` is `parser` or `missing`, else 1 h), `fullScan = fullScanRunning ? 'error' : null`, `known` unchanged, no upsert/close.
- fulfilled: `status='ok'`, `error=null`, `count = jobs.length`, `ats = data.ats ?? null`, `url = data.url`, `nextCheck = nextCheckFor(...)`, `fullScan = fullScanRunning ? 'ok' : null`. For each raw job: `url = canonical(raw.url)`, `id = idFor(url)`, `fingerprint = idFor(raw.title + raw.description)`, `match = matchJob(raw.title, raw.description)`; skip when `match.kind === 'skip'` and no old job; `fresh = source.baseline && !source.known[id] && !old`; job = `{...raw, url, id, sourceId, company: source.name, firstSeen: old?.firstSeen ?? nowIso, lastSeen: nowIso, updatedAt: old && source.known[id] === fingerprint ? old.updatedAt : nowIso, isNew: old?.isNew || fresh, viewed: old?.viewed ?? false, closed: false, match}`; queue when `fresh && match.kind==='match' && queueApplications && settings.autoApply && !fullScanRunning && !hasApplication(id)`. `known`: when `data.complete` → only this run's ids, and every old job id not in it goes to `close`; else merge `{...source.known, ...known}`. `baseline = true`.
- `lastScan = manual ? null : nowIso`; `newJobs` = number of fresh jobs with `match.kind==='match'`.
- `nextCheckFor`: `Math.max(src.group==='startups' ? Math.max(intervalMinutes, STARTUP_RECHECK_MINUTES) : src.ats ? intervalMinutes : HTML_RECHECK_MINUTES, recheckMinutes ?? 0)` minutes after `now`.
- `sortSnapshotJobs`: same comparator as `snapshot()` in `monitor.ts:116` (unviewed first, then new, then remote, then score desc).

- [ ] **Step 1: Move `idFor`, `canonical`, `atsUrl` to `ids.ts`**; in `store.ts` replace their definitions with `export { idFor, canonical, atsUrl } from "./ids.ts";` (temporary). Add the types above to `types.ts`.

- [ ] **Step 2: Write the failing tests** `src/lib/direct/__tests__/scan-core.test.ts`. Port these cases from `monitor.test.ts` to pure calls (no mocks needed except none — `matchJob` is real):

```ts
import { describe, it, expect } from "vitest";
import { applyResult, nextCheckFor, errorNextCheck, sortSnapshotJobs, HTML_RECHECK_MINUTES } from "../scan-core";
import { idFor } from "../ids";
import type { ScanSource, DirectState } from "../types";
const NOW = Date.parse("2026-11-12T10:00:00Z");
const settings: DirectState["settings"] = { monitoring: true, autoApply: true, intervalMinutes: 30, dailyLimit: 10 };
const raw = { title: "Frontend Engineer", url: "https://jobs.example.com/1", applyUrl: "https://jobs.example.com/1/apply", description: "Build React interfaces with TypeScript.", locations: ["Remote"], remote: "remote" as const, published: null };
const source = (over: Partial<ScanSource> = {}): ScanSource => ({ id: "s", name: "Example", url: "https://example.com", ats: "lever:example", enabled: true, status: "pending", known: {}, ...over });
const ok = (jobs = [raw], complete = true) => ({ status: "fulfilled" as const, value: { jobs, url: "https://example.com", ats: "lever:example", complete } });
const base = { lane: "main" as const, old: [], settings, fullScanRunning: false, queueApplications: true, hasApplication: () => false, now: NOW, manual: false };

describe("applyResult", () => {
  it("baselines without queueing on the first pass", () => {
    const { payload } = applyResult({ ...base, source: source(), result: ok() });
    expect(payload.upsert[0].isNew).toBe(false);
    expect(payload.queue).toEqual([]);
    expect(payload.source.baseline).toBe(true);
  });
  it("queues a new match after baseline, once", () => {
    const first = applyResult({ ...base, source: source(), result: ok() }).payload;
    const second = applyResult({ ...base, source: source({ baseline: true, known: first.source.known }), old: first.upsert,
      result: ok([raw, { ...raw, url: "https://jobs.example.com/2" }]) });
    expect(second.payload.queue).toEqual([idFor("https://jobs.example.com/2")]);
    expect(second.newJobs).toBe(1);
    const third = applyResult({ ...base, source: source({ baseline: true, known: second.payload.source.known }), old: second.payload.upsert,
      result: ok([raw, { ...raw, url: "https://jobs.example.com/2" }]), hasApplication: () => true });
    expect(third.payload.queue).toEqual([]);
  });
  it("keeps viewed marks", () => {
    const first = applyResult({ ...base, source: source(), result: ok() }).payload;
    const again = applyResult({ ...base, source: source({ baseline: true, known: first.source.known }), old: [{ ...first.upsert[0], viewed: true }], result: ok() });
    expect(again.payload.upsert[0].viewed).toBe(true);
  });
  it("does not close jobs when the source fails and backs off an hour", () => {
    const r = applyResult({ ...base, source: source({ baseline: true, known: { a: "x" } }), result: { status: "rejected", reason: new Error("HTTP 503") } });
    expect(r.payload.close).toEqual([]);
    expect(r.payload.source.status).toBe("error");
    expect(r.payload.source.known).toEqual({ a: "x" });
    expect(Date.parse(r.payload.source.nextCheck!) - NOW).toBe(3600000);
  });
  it("backs off missing parsers for a day", () => {
    expect(Date.parse(errorNextCheck("Немає парсера для цього сайту", NOW)) - NOW).toBeGreaterThanOrEqual(86400000 - 1);
  });
  it("closes jobs only on a complete snapshot", () => {
    const first = applyResult({ ...base, source: source(), result: ok() }).payload;
    const partial = applyResult({ ...base, source: source({ baseline: true, known: first.source.known }), old: first.upsert, result: ok([], false) });
    expect(partial.payload.close).toEqual([]);
    const complete = applyResult({ ...base, source: source({ baseline: true, known: first.source.known }), old: first.upsert, result: ok([], true) });
    expect(complete.payload.close).toEqual([first.upsert[0].id]);
  });
  it("marks full-scan progress and never queues during a full scan", () => {
    const first = applyResult({ ...base, source: source(), result: ok() }).payload;
    const r = applyResult({ ...base, fullScanRunning: true, source: source({ baseline: true, known: first.source.known }), old: first.upsert,
      result: ok([raw, { ...raw, url: "https://jobs.example.com/3" }]) });
    expect(r.payload.source.fullScan).toBe("ok");
    expect(r.payload.queue).toEqual([]);
  });
  it("records skipped for a disabled source during a full scan", () => {
    const r = applyResult({ ...base, fullScanRunning: true, source: source(), result: { status: "fulfilled", value: null } });
    expect(r.payload.source.fullScan).toBe("skipped");
    expect(r.payload.upsert).toEqual([]);
  });
  it("manual checks do not touch lastScan", () => {
    expect(applyResult({ ...base, manual: true, source: source(), result: ok() }).payload.lastScan).toBeNull();
  });
});
describe("nextCheckFor", () => {
  it("uses the interval for ATS, 12 h for HTML, ≥60 min for startups, and a longer source request", () => {
    expect(Date.parse(nextCheckFor({ ats: "lever:x" }, 30, undefined, NOW)) - NOW).toBe(30 * 60000);
    expect(Date.parse(nextCheckFor({}, 30, undefined, NOW)) - NOW).toBe(HTML_RECHECK_MINUTES * 60000);
    expect(Date.parse(nextCheckFor({ ats: "ashby:x", group: "startups" }, 30, undefined, NOW)) - NOW).toBe(60 * 60000);
    expect(Date.parse(nextCheckFor({ ats: "lever:x" }, 30, 360, NOW)) - NOW).toBe(360 * 60000);
  });
});
describe("sortSnapshotJobs", () => {
  it("puts viewed last, then new, remote and score", () => {
    const j = (id: string, o: object) => ({ id, viewed: false, isNew: false, remote: "office", match: { score: 1 }, ...o }) as never;
    expect(sortSnapshotJobs([j("v", { viewed: true, isNew: true }), j("s", { match: { score: 5 } }), j("n", { isNew: true }), j("r", { remote: "remote" })]).map((x: { id: string }) => x.id))
      .toEqual(["n", "r", "s", "v"]);
  });
});
```

Check the exact text of a "parser" error in `src/lib/direct/issues.ts` and use a message that `sourceIssue` classifies as `parser`.

- [ ] **Step 3: Run** `npx vitest run src/lib/direct/__tests__/scan-core.test.ts` — expected FAIL (module missing).
- [ ] **Step 4: Implement `scan-core.ts`** per the behaviour above. Imports: `./ids.ts`, `./match.ts`, `./issues.ts`, types from `./types.ts`, `SourceResult` type from `./sources.ts` (type-only import).
- [ ] **Step 5: Run the same test** — expected PASS.
- [ ] **Step 6: Commit** — `Add pure scan core for database-backed monitoring`

---

### Task 3: Owner/worker/cron auth

**Model:** Haiku. **Files:** create `src/lib/direct/auth.ts`, `src/lib/direct/__tests__/auth.test.ts`; modify `src/proxy.ts`.

**Interfaces — Produces:**

```ts
export const OWNER_COOKIE = "direct_owner";
export function ownerToken(secret: string): string;            // hex HMAC-SHA256(secret, "direct-owner-v1")
export function checkSecret(given: string, expected: string): boolean; // constant time, false if either empty
export function isOwner(request: Request): boolean;            // cookie direct_owner === ownerToken(DIRECT_OWNER_SECRET)
export function isWorker(request: Request): boolean;           // Authorization: Bearer DIRECT_WORKER_TOKEN
export function isCron(request: Request): boolean;             // Authorization: Bearer DIRECT_CRON_SECRET
export class HttpError extends Error { constructor(public status: number, message: string) }
export function requireOwner(request: Request): void;          // throws HttpError(401,'Потрібен вхід')
```

- [ ] **Step 1: Failing test**

```ts
import { describe, it, expect, beforeEach } from "vitest";
import { ownerToken, checkSecret, isOwner, isWorker, isCron, requireOwner, OWNER_COOKIE } from "../auth";
const req = (headers: Record<string, string>) => new Request("https://app.test/api/direct", { headers });
beforeEach(() => { process.env.DIRECT_OWNER_SECRET = "owner-secret"; process.env.DIRECT_WORKER_TOKEN = "worker"; process.env.DIRECT_CRON_SECRET = "cron"; });
describe("direct auth", () => {
  it("signs a stable owner token that does not reveal the secret", () => {
    expect(ownerToken("owner-secret")).toMatch(/^[0-9a-f]{64}$/);
    expect(ownerToken("owner-secret")).toBe(ownerToken("owner-secret"));
    expect(ownerToken("owner-secret")).not.toContain("owner-secret");
  });
  it("compares secrets in constant time and rejects empty values", () => {
    expect(checkSecret("a", "a")).toBe(true); expect(checkSecret("a", "b")).toBe(false);
    expect(checkSecret("", "")).toBe(false); expect(checkSecret("ab", "a")).toBe(false);
  });
  it("recognises the owner cookie", () => {
    expect(isOwner(req({ cookie: `${OWNER_COOKIE}=${ownerToken("owner-secret")}` }))).toBe(true);
    expect(isOwner(req({ cookie: `${OWNER_COOKIE}=nope` }))).toBe(false);
    expect(() => requireOwner(req({}))).toThrow("Потрібен вхід");
  });
  it("is closed when secrets are unset", () => {
    delete process.env.DIRECT_OWNER_SECRET; delete process.env.DIRECT_WORKER_TOKEN; delete process.env.DIRECT_CRON_SECRET;
    expect(isOwner(req({ cookie: `${OWNER_COOKIE}=${ownerToken("")}` }))).toBe(false);
    expect(isWorker(req({ authorization: "Bearer " }))).toBe(false);
    expect(isCron(req({ authorization: "Bearer " }))).toBe(false);
  });
  it("accepts bearer tokens", () => {
    expect(isWorker(req({ authorization: "Bearer worker" }))).toBe(true);
    expect(isCron(req({ authorization: "Bearer cron" }))).toBe(true);
    expect(isCron(req({ authorization: "Bearer worker" }))).toBe(false);
  });
});
```

- [ ] **Step 2: Run** `npx vitest run src/lib/direct/__tests__/auth.test.ts` — FAIL.
- [ ] **Step 3: Implement** with `node:crypto` (`createHmac`, `timingSafeEqual` on equal-length buffers; return false on length mismatch). Parse the cookie header manually (split on `;`, trim, split first `=`).
- [ ] **Step 4: `src/proxy.ts`** — extend the exclusion: `if (pathname.startsWith("/api/cron") || pathname.startsWith("/api/telegram") || pathname.startsWith("/api/direct"))`, and update the comment above it to say Direct has its own owner/worker/cron auth.
- [ ] **Step 5: Run the test** — PASS. **Commit** — `Add owner, worker and cron auth for Direct`

---

### Task 4: Supabase repository `db.ts`

**Model:** Sonnet. **Files:** create `src/lib/direct/db.ts`; `npm install @supabase/supabase-js@^2.119.0`.

**Interfaces — Consumes:** SQL names from Task 1, types from Task 2. **Produces** (all `async`, throw `Error` with the Supabase message on failure):

```ts
export class DirectDbMissing extends Error {}               // thrown by client() when env is missing
export function client(): SupabaseClient;                   // cached; SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY; auth: {persistSession:false}
export function getSettings(): Promise<DirectSettingsRow>;
export function getLane(lane: Lane): Promise<LaneRow>;
export function claimLease(lane: Lane, leaseId: string, seconds: number): Promise<boolean>;
export function releaseLease(lane: Lane, leaseId: string): Promise<void>;
export function dueSources(lane: Lane, opts: { fullScan: boolean; limit: number; now: Date }): Promise<ScanSource[]>;
export function getSource(id: string): Promise<ScanSource | null>;
export function oldJobs(sourceId: string): Promise<OldJob[]>;
export function applicationJobIds(jobIds: string[]): Promise<Set<string>>;
export function applySourceResult(payload: SourceResultPayload): Promise<void>;
export function logTick(entry: TickLogEntry): Promise<void>;
export function revision(): Promise<number>;
export function snapshot(): Promise<DirectSnapshot>;
export function getJob(id: string): Promise<DirectJob | null>;
export function setViewed(jobId: string, viewed: boolean): Promise<void>;
export function updateSettings(patch: Partial<DirectState["settings"]>): Promise<void>;
export function updateCandidate(patch: Partial<Candidate>): Promise<void>;
export function setSourceEnabled(id: string, enabled: boolean): Promise<void>;
export function prepareApplication(jobId: string, dispatch: boolean): Promise<void>;
export function cancelApplication(id: string): Promise<void>;
export function saveAnswers(id: string, answers: Record<string, string>): Promise<void>;
export function applyWorkerResult(id: string, status: ApplicationStatus, message: string, fields?: string[], proof?: string): Promise<void>;
export function claimApplication(): Promise<{ application: Application; job: DirectJob; candidate: Candidate } | null>;
export function fullScan(lane: Lane, action: "start" | "pause" | "resume"): Promise<void>;
export function setStartupsRefresh(value: DirectState["startupsRefresh"]): Promise<void>;
export function upsertStartups(entries: { id: string; name: string; ats: string; url: string }[]): Promise<number>;
export function uploadResume(name: string, pdf: Uint8Array): Promise<void>;
export function resumeSignedUrl(seconds: number): Promise<string>;
export function loadStateForMcp(): Promise<DirectState>;   // full state incl. descriptions, candidate blanked
```

Implementation rules:
- Row mapping helpers `toSource(row)`, `toJob(row)`, `toApplication(row)` convert snake_case → camelCase; `grp` → `group` (omit when null); `full_scan` → `fullScan`; `match_kind` is not exposed.
- `dueSources`: lane filter is `grp is null` for `main`, `grp = 'startups'` for `startups`. When `opts.fullScan`: `.eq('full_scan','pending')` ordered by `id`, limit. Otherwise: `.eq('enabled', true).or('next_check.is.null,next_check.lte.<iso now>')`, order `next_check` ascending `nullsFirst: true`, limit. Keep the old priority: of `limit`, at most 20 % may be sources with `baseline = false and status <> 'ok'` — do it with two queries (`limit*0.8` working, then fill from failing) to keep the "working sources are not starved by failing ones" behaviour (`monitor.test.ts` "checks working HTML sources even behind a backlog of failing ATS boards").
- `snapshot()`: parallel queries — settings, lanes, revision, last 10 `direct_tick_log` (desc), sources (all columns except `known`, plus `trackedCount` computed by selecting `known` keys count: use `select('id,name,...,known')` is too big — instead add a generated column? No: compute in SQL with a view. **Add to `0001_direct.sql`** a view `direct_sources_view` = all source columns except `known` plus `(select count(*) from jsonb_object_keys(known)) as tracked_count`, `security_invoker = true`; add a SQL test asserting `tracked_count`), jobs (`select` every column except `description`, `.neq('match_kind','skip')`, and `.or('closed.eq.false,last_seen.gte.<now-30d>')`), applications. Jobs ordered with `sortSnapshotJobs`.
- Supabase returns at most 1000 rows per request: page through sources and jobs with `.range(from, from+999)` until a short page.
- `prepareApplication`: existing application with status in `ready|needs_input|cancelled` → set `queued`, `dispatch`, `updated_at`; another status → throw `'Заявка вже обробляється або надіслана'`; none → insert `{id:'app-'+jobId, job_id, dispatch, status:'queued', message:'У черзі на перевірку форми'}` after checking the job exists and is not closed (`'Вакансія недоступна'`).
- `cancelApplication`: only from `queued|ready|needs_input` (`.in('status',[...])`, throw `'Неможливо скасувати на цьому етапі'` when 0 rows updated — use `.select('id')` to count).
- `saveAnswers`: only when status `needs_input`; merge answers (read-modify-write is acceptable: single owner); keys ≤ 300 chars, skip `__proto__|constructor|prototype`, values sliced to 3000.
- `applyWorkerResult`: allowed transitions `processing → ready|needs_input|submitting|cancelled`, `submitting → submitted|uncertain|needs_input`; conditional update `.eq('id',id).in('status', fromStatesFor(status))`; throw `'Невалідний перехід стану заявки'` when 0 rows.
- `upsertStartups`: upsert `{id,name,url,ats,grp:'startups',enabled:true}` (`onConflict:'id'`, do not overwrite `known/baseline/status`: use `ignoreDuplicates:false` with only those columns), then `update enabled=false` for `grp='startups'` ids not in the list. Return count.
- `uploadResume`: `storage.from('direct').upload('resume.pdf', pdf, {contentType:'application/pdf', upsert:true})`, then `update direct_settings set resume_name`.
- `client()` throws `new DirectDbMissing('Supabase не налаштовано: задай SUPABASE_URL і SUPABASE_SERVICE_ROLE_KEY')` when env missing.

- [ ] **Step 1:** Add `direct_sources_view` (+ grant select to `service_role`, revoke from anon/authenticated) to `0001_direct.sql` and a test to `supabase/tests/direct.sql`: `select pg_temp.check((select tracked_count from direct_sources_view where id='s1')=0,'tracked count');` (after the full-scan reset, `known` is `{}`). Run `scripts/direct/test-sql.sh` — PASS.
- [ ] **Step 2:** Install the dependency and write `db.ts`.
- [ ] **Step 3:** `npx tsc --noEmit -p .` limited check: run `npx tsc --noEmit` and fix errors **only in `db.ts`** (other files still reference the old store until Task 5).
- [ ] **Step 4: Commit** — `Add Supabase repository for Direct`

---

### Task 5: Monitor orchestration over the repository

**Model:** Sonnet. **Files:** rewrite `src/lib/direct/monitor.ts`, rewrite `src/lib/direct/__tests__/monitor.test.ts`; delete `src/lib/direct/store.ts` and the `startupList`-specific tests in `src/lib/direct/__tests__/startups.test.ts` (keep the `refreshStatus` test); modify `src/lib/direct/startups-refresh.ts` (`REFRESH_STALE_MS = 40 * 60 * 1000`); modify `src/lib/direct/network.ts` (`withSourceDeadline(work, ms = 25000)`, message `Source timeout (${ms/1000}s)`).

**Interfaces — Consumes:** `db.ts` (Task 4), `scan-core.ts` (Task 2), `fetchSource` from `sources.ts`. **Produces:**

```ts
export const LANES: Lane[];                       // ['main','startups']
export const TICK = { leaseSeconds: 150, budgetMs: 80000, limit: 40, concurrency: 6, sourceDeadlineMs: 25000 };
export interface LaneReport { lane: Lane; checked: number; errors: number; newJobs: number; skipped?: "lease" | "off" }
export function tick(opts?: { force?: boolean; now?: () => number }): Promise<LaneReport[]>;
export function scanSource(sourceId: string): Promise<void>;
export function fullScanAction(action: "start" | "pause" | "resume", lane?: Lane): Promise<void>;
export function claim(): ReturnType<typeof db.claimApplication>;
```

Behaviour:
- `tick` → `Promise.all(LANES.map(runLane))`. `runLane(lane)`:
  1. `settings = await db.getSettings()`, `laneRow = await db.getLane(lane)`; `running = laneRow.fullScan?.status === 'running'`. If `!settings.settings.monitoring && !force && !running` → log and return `{skipped:'off'}`.
  2. `leaseId = randomUUID()`; `if (!(await db.claimLease(lane, leaseId, TICK.leaseSeconds)))` → return `{skipped:'lease'}` (no tick log row for lease skips).
  3. `sources = await db.dueSources(lane, {fullScan: running, limit: TICK.limit, now: new Date(now())})`.
  4. Process with a worker pool of `TICK.concurrency`: each worker takes the next source while `now() - started < TICK.budgetMs`. Per source: `old = await db.oldJobs(id)`; `result = await Promise.allSettled([source.enabled ? withSourceDeadline(() => fetchSource(source), TICK.sourceDeadlineMs) : Promise.resolve(null)])`; `apps = await db.applicationJobIds(old.map(o=>o.id).concat(...))` — simpler: pass `hasApplication` backed by one `db.applicationJobIds` query over the ids produced (call `applyResult` with `hasApplication: () => false` first, then filter `payload.queue` through `applicationJobIds`); `await db.applySourceResult(payload)`. A thrown `applySourceResult` counts as an error and is not retried in this tick.
  5. `finally`: `db.releaseLease(lane, leaseId)` and `db.logTick({lane, checked, errors, newJobs, durationMs, note})` (note: `'full scan'` when running).
- `scanSource(id)`: validate `typeof id === 'string' && id` (`'Невалідне джерело'`), `getSource` (`'Джерело не знайдено'`), `enabled` (`'Джерело призупинено'`), claim lease of its lane (`'Перевірка вже триває'` when false), fetch, `applyResult({... manual:true, queueApplications:false, fullScanRunning:false})`, but keep the source's existing `fullScan` value (pass `source.fullScan ?? null` through), apply, release.
- `fullScanAction` → `db.fullScan(lane ?? 'main', action)`.
- `claim` → `db.claimApplication()`.

- [ ] **Step 1: Rewrite `monitor.test.ts`** with `vi.mock('../db', ...)` (an in-memory fake with the functions above: sources array, jobs map, lanes with lease fields, applications, logs) and `vi.mock('../sources', () => ({ fetchSource: (...a) => mocks.fetch(...a) }))`. Port these behaviours (the per-source data rules are already covered in `scan-core.test.ts`; here cover orchestration):

```ts
it('skips a lane whose lease is held and still scans the other', ...)          // main lease held → [{lane:'main',skipped:'lease'}, {lane:'startups',checked:1,...}]
it('does nothing while monitoring is off unless forced or a full scan runs', ...)
it('stops starting sources after the time budget', ...)                         // fake now(): +81 s after first source → checked === 1 of 5
it('limits concurrency to 6', ...)                                             // count in-flight fetches with deferred promises
it('releases the lease and logs a tick even when a write fails', ...)
it('checks only the requested enabled source and keeps full-scan progress', ...)
it('rejects invalid or disabled source IDs without fetching', ...)            // same three error messages as before
it('reports a held scan lease for a manual check', ...)                        // 'Перевірка вже триває'
it('filters queued jobs through existing applications', ...)
```

Write each test fully (setup fake state, call, assert); keep the fake small (~60 lines).

- [ ] **Step 2: Run** `npx vitest run src/lib/direct/__tests__/monitor.test.ts` — FAIL.
- [ ] **Step 3: Implement `monitor.ts`**, delete `store.ts`, update imports of `idFor/canonical/atsUrl` across `src/` to `./ids` / `@/lib/direct/ids` (`grep -rn "direct/store\|'./store'\|\"./store\"" src scripts`). `douSlugs()` backfill is dropped: the migration script (Task 10) writes `dou` for every source.
- [ ] **Step 4: Run** monitor and scan-core tests — PASS.
- [ ] **Step 5: Commit** — `Run Direct scans as budgeted ticks over Supabase`

---

### Task 6: Route handlers

**Model:** Sonnet. **Files:** rewrite `src/app/api/direct/route.ts`; create `src/app/api/direct/tick/route.ts`, `src/app/api/direct/login/route.ts`; create `src/app/api/direct/__tests__/routes.test.ts`.

Read `node_modules/next/dist/docs/` for route handlers and cookies first.

**Interfaces — Consumes:** `auth.ts`, `db.ts`, `monitor.ts`.

`/api/direct/route.ts` (`runtime='nodejs'`, `maxDuration=60`, `dynamic='force-dynamic'`):
- Shared `handle(fn)` wrapper: `HttpError` → its status; `DirectDbMissing` → 503; other `Error` → 400 with `{error: message}`. All responses `Cache-Control: no-store`.
- `GET`:
  - `action=resume`: `isWorker || isOwner` else 401 → `{url: await db.resumeSignedUrl(60)}`.
  - everything else requires owner.
  - `action=version` → `{revision}`.
  - `action=job&id=` → `db.getJob` or 404 `'Вакансію не знайдено'`.
  - default → `db.snapshot()`.
- `POST`:
  - `content-length > 6_000_000` → 400 `'Запит завеликий'`.
  - multipart (owner): field `resume`, `File`, ≤ 5 MB, starts with `%PDF-` → `db.uploadResume(name sanitized as today: strip CR/LF, ≤150 chars, bytes)`.
  - JSON body, `switch(body.action)`:
    - worker-only (`isWorker`, else 403 `'Лише worker'`): `claim` → `NextResponse.json(await claim())`; `result` → `db.applyWorkerResult(id, status, String(message||'').slice(0,1000), fields filtered to strings ≤30, proof ≤500)`.
    - owner-only: `scan` → `tick({force:true})` and return the reports; `scan_source` → `scanSource(body.id)`; `full_start|full_pause|full_resume` → `fullScanAction(…, body.lane==='startups'?'startups':'main')`; `settings` (same validation as today but `intervalMinutes` 10..1440); `viewed`; `candidate` (trim, ≤300); `source` (`enabled` boolean → `setSourceEnabled`, which also clears `next_check`); `prepare|apply` → `prepareApplication(jobId, action==='apply')`; `cancel`; `answers`; `startups_refresh` → if `refreshStatus(current) === 'running'` throw `'Оновлення списку стартапів уже триває'`; `fetch('https://api.github.com/repos/${GITHUB_REPO}/actions/workflows/startups-refresh.yml/dispatches', {method:'POST', headers:{Authorization:'Bearer '+GITHUB_DISPATCH_TOKEN, Accept:'application/vnd.github+json', 'X-GitHub-Api-Version':'2022-11-28'}, body: JSON.stringify({ref:'main'})})`; non-204 → throw `'GitHub не запустив оновлення: HTTP <status>'`; missing token → throw `'Оновлення стартапів не налаштоване: задай GITHUB_DISPATCH_TOKEN'`; on success `db.setStartupsRefresh({status:'running', startedAt: now})`.
    - unknown → `'Невідома дія'`.
  - The `worker_start` action is removed.
- `/api/direct/tick/route.ts`: `maxDuration=120`; `POST` and `GET` (pg_net posts; GET allows manual curl) require `isCron || isOwner` (else 401) → `NextResponse.json({lanes: await tick()})`.
- `/api/direct/login/route.ts`: `POST {secret}`: `checkSecret(secret, DIRECT_OWNER_SECRET ?? '')` else 401 `'Невірний секрет'` (add a fixed 500 ms delay on failure); success sets cookie `OWNER_COOKIE=ownerToken(secret)`, `httpOnly`, `secure` (true unless `NODE_ENV==='development'`), `sameSite:'strict'`, `path:'/api/direct'`, `maxAge: 30*86400`. `DELETE` clears it (`maxAge:0`).

- [ ] **Step 1: Failing tests** in `routes.test.ts` — mock `@/lib/direct/db` and `@/lib/direct/monitor`, import the handlers, call them with `new Request(...)`:

```ts
it('rejects snapshot without owner cookie (401)')
it('returns the revision for the owner')
it('returns 503 when Supabase env is missing')                       // db.snapshot throws new DirectDbMissing('...')
it('allows worker claim with bearer and refuses it for the owner (403)')
it('tick requires cron secret or owner')                             // 401 without, 200 with Bearer cron
it('login sets an httpOnly cookie on the right secret and 401 otherwise')
it('startups_refresh dispatches the workflow and marks running')    // stub global fetch → 204, assert URL and body
it('refuses a second startups refresh while one is running')
```

Each test written in full with explicit setup/asserts.
- [ ] **Step 2:** `npx vitest run src/app/api/direct/__tests__/routes.test.ts` — FAIL.
- [ ] **Step 3: Implement** the three route files.
- [ ] **Step 4:** Run the same test — PASS.
- [ ] **Step 5: Commit** — `Serve Direct API from Supabase with owner, worker and cron auth`

---

### Task 7: Direct UI — data hook, login, tick log, lazy descriptions

**Model:** Sonnet. **Files:** create `src/components/direct/useDirectData.ts`, `src/components/direct/DirectLogin.tsx`, `src/components/direct/TickLog.tsx`; modify `DirectTab.tsx`, `StartupsTab.tsx`, `DirectJobCards.tsx`.

**Interfaces — Produces:**

```ts
export function useDirectData(): {
  data: DirectSnapshot | null; error: string; busy: boolean; needsLogin: boolean;
  reload: () => Promise<void>;                                  // force snapshot load
  action: (body: Record<string, unknown>) => Promise<unknown>;  // POST /api/direct, then reload; 401 → needsLogin
  login: (secret: string) => Promise<boolean>;
  logout: () => Promise<void>;
  loadJob: (id: string) => Promise<DirectJob>;                  // GET ?action=job&id=, cached in a ref Map
};
```

Rules:
- On mount: load snapshot. Every 15 s: `GET ?action=version`; reload the snapshot only when `revision` differs from the last snapshot's `revision`. Skip polling while `document.hidden`.
- Keep the existing reference-equality optimisation (do not replace `jobs`/`applications` arrays when JSON-equal).
- `401` from any call → `needsLogin = true`, polling stops until `login` succeeds.
- Both `DirectTab` and `StartupsTab` use the hook (removes their duplicated `load` / `action`). Types change from `ViewState` to `DirectSnapshot`; `fullScan` comes from `data.lanes.main` / `data.lanes.startups`.
- `DirectTab`:
  - Header buttons: «Перевірити зараз» → `action({action:'scan'})`; the worker button becomes a toggle «Пауза моніторингу» / «Увімкнути моніторинг» → `action({action:'settings', monitoring: !data.settings.monitoring})`.
  - Status line: `Останній цикл: {time(data.lastScan)} · Наступний ≈ {time(lastScan + 10 min)}` and, only when `autoApply` is on, the worker heartbeat state («Worker автоподачі на зв'язку» / «Worker автоподачі не запущений — заявки чекають»).
  - Replace the copy that says checks need the computer on: «Перевірки працюють на сервері кожні ~10 хв, навіть коли вкладка закрита. ATS-джерела — раз на {intervalMinutes} хв, сайти компаній — раз на 12 год.»
  - Render `<TickLog ticks={data.ticks}/>` under the monitoring panel: table with time, lane («Компанії» / «Стартапи»), checked, errors, new matches, duration in s.
  - While `data.lanes.main?.status === 'running' || data.lanes.startups?.status === 'running'` and the tab is visible, call `fetch('/api/direct/tick', {method:'POST'})` every 15 s (ignore the response; the version poll picks up changes).
  - Interval input in the profile/settings view: min 10.
  - A «Вийти» ghost button in the header calls `logout`.
- `needsLogin` → render `<DirectLogin onLogin={login} error={error}/>`: one password input «Секрет власника», submit button «Увійти», short note «Задається змінною DIRECT_OWNER_SECRET на Vercel.»
- `DirectJobCards`: when a job dialog opens, call `loadJob(id)` and show a «Завантажуємо опис…» line until it resolves; use the loaded `description`. Add a `loadJob` prop.
- No visual redesign here — keep existing classes.

- [ ] **Step 1:** Implement the hook and components. Add a test `src/components/direct/__tests__/useDirectData.test.tsx` (jsdom, `@testing-library/react` is not installed — use `react-dom/client` + `act` from `react`; render a probe component that prints `data?.revision` and `needsLogin`) covering: loads snapshot once, does not reload when the revision is unchanged, reloads when it changes, sets `needsLogin` on 401. Use `vi.useFakeTimers()` and a stubbed `global.fetch`.
- [ ] **Step 2:** `npx vitest run src/components/direct/__tests__/useDirectData.test.tsx` — PASS.
- [ ] **Step 3: Commit** — `Poll Direct by revision, add owner login and tick log`

---

### Task 8: Local auto-apply worker and MCP over Supabase

**Model:** Sonnet. **Files:** rewrite `scripts/direct-worker.mjs`; modify `scripts/direct-mcp.mjs`, `scripts/direct/apply.mjs` (only if its resume path handling needs a temp file); modify `package.json` scripts (`direct:worker` → `node --env-file-if-exists=.env scripts/direct-worker.mjs`; `direct:mcp` add `--env-file-if-exists=.env`).

Worker:
```js
// env: DIRECT_APP_URL (https://<prod>), DIRECT_WORKER_TOKEN
const base = process.env.DIRECT_APP_URL; const token = process.env.DIRECT_WORKER_TOKEN;
if (!base || !token) throw new Error('Set DIRECT_APP_URL and DIRECT_WORKER_TOKEN');
// api(body): POST `${base}/api/direct` with Authorization: Bearer token, JSON, 240 s timeout; throws data.error on !ok
// loop until SIGINT/SIGTERM: task = await api({action:'claim'}); if task: download resume —
//   const {url} = await (await fetch(`${base}/api/direct?action=resume`, {headers:{Authorization:`Bearer ${token}`}})).json();
//   write bytes to join(tmpdir(), `direct-resume-${process.pid}.pdf`) (mode 0o600), run withBrowser/applyInPage exactly as today
//   with resumePath = that file and report = (status,message,fields=[],proof='') => api({action:'result', id: task.application.id, status, message, fields, proof});
//   delete the temp file in finally.
// sleep 10 s between iterations (30 s when claim returned null); --once runs one iteration.
```

MCP: replace `readState` with `loadStateForMcp()` imported from `../src/lib/direct/db.ts`; `mark_viewed` calls `setViewed(id, true)` from `db.ts` directly (no app URL, no loopback check). Update the header comment. Keep tool names/schemas identical. Make sure `db.ts` imports resolve under plain Node (`node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON scripts/direct-mcp.mjs` must start and list tools).

- [ ] **Step 1:** Implement both scripts.
- [ ] **Step 2:** Smoke without network: `SUPABASE_URL= node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON -e "import('./scripts/direct-mcp.mjs')"` must fail only with the `DirectDbMissing` message on first tool call, not with an import/resolution error. Simplest check: `node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON -e "import('./src/lib/direct/db.ts').then(m=>console.log(Object.keys(m).length))"` prints a number.
- [ ] **Step 3:** Existing `mcp.test.ts` still passes: `npx vitest run src/lib/direct/__tests__/mcp.test.ts`.
- [ ] **Step 4: Commit** — `Point auto-apply worker and MCP server at Supabase`

---

### Task 9: Startups collector to Supabase + GitHub workflow

**Model:** Haiku. **Files:** modify `research/startups/collect.mjs`; create `.github/workflows/startups-refresh.yml`.

- In `collect.mjs`: `const toSupabase = process.argv.includes('--supabase');`. When set: before collecting `await setStartupsRefresh({status:'running', startedAt})` (import `setStartupsRefresh, upsertStartups` from `../../src/lib/direct/db.ts`, and `atsUrl, idFor, canonical` from `../../src/lib/direct/ids.ts`); after building `entries`, map to `{id: idFor(canonical(atsUrl(e.ats))), name: e.name, ats: e.ats, url: atsUrl(e.ats)}` (dedupe by id, same validation regex as the old `startupList`: `/^(lever|ashby|greenhouse|workable|smartrecruiters):[^:\s/]+$/`), `count = await upsertStartups(list)`, then `setStartupsRefresh({status:'done', startedAt, finishedAt, count})`. Wrap the whole run in try/catch → `setStartupsRefresh({status:'error', startedAt, finishedAt, error: message.slice(0,300)})` and `process.exit(1)`. Still write `startups.json` in both modes.
- Workflow:

```yaml
name: Startups refresh
on:
  workflow_dispatch:
  schedule:
    - cron: "0 5 * * 1"
jobs:
  collect:
    runs-on: ubuntu-latest
    timeout-minutes: 40
    defaults: { run: { working-directory: job-search-next } }
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with: { node-version: "24", cache: npm, cache-dependency-path: job-search-next/package-lock.json }
      - run: npm ci
      - run: node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON research/startups/collect.mjs --supabase
        env:
          SUPABASE_URL: ${{ secrets.SUPABASE_URL }}
          SUPABASE_SERVICE_ROLE_KEY: ${{ secrets.SUPABASE_SERVICE_ROLE_KEY }}
```

Before writing `working-directory`, check whether the git root is `job-search-next/` itself (`git rev-parse --show-toplevel`). It is — so drop `defaults.run.working-directory` and use `cache-dependency-path: package-lock.json`. Node 24 supports type stripping by default.
- [ ] **Commit** — `Refresh startups from GitHub Actions into Supabase`

---

### Task 10: Data migration script, cron SQL, config and docs

**Model:** Sonnet for the script, Haiku for docs. **Files:** create `scripts/direct/migrate-to-supabase.mjs`, `supabase/migrations/0002_cron.sql`; modify `next.config.ts`, `.env.example`, `README.md`, `docs/direct-monitoring.md`, `package.json` (`"direct:migrate": "node --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --env-file-if-exists=.env scripts/direct/migrate-to-supabase.mjs"`, `"test:sql": "scripts/direct/test-sql.sh"`).

Migration script (uses supabase-js directly via `client()` from `db.ts`):
- If `.direct/state.json` exists: read it. Else build the initial state with the old `initial()` logic from `src/lib/direct/store.ts` (recover it from git: `git show HEAD~4:src/lib/direct/store.ts` — copy `initial()` + `catalogSources` + `douSlug` usage into the script) plus startups from `research/startups/startups.json`.
- Backfill `dou` for sources missing it from `research/ua-companies/companies.json` (old `douSlugs()` logic).
- Upsert in batches of 500: sources (`grp` from `group`, `full_scan` from the main/startups `fullScan.completed` map when that scan is not completed: `pending` for ids in `sourceIds` without a completed entry, else the completed value), jobs (`match_kind` from `match.kind`; skip jobs whose `sourceId` is unknown), applications (keep their ids), settings singleton (`intervalMinutes` raised to ≥ 10, set to 30 if it was 10 — print a note), lanes (`full_scan` meta from `fullScan`/`startupsScan.fullScan` without `sourceIds/completed`), `total_catalog`.
- Upload `.direct/resume.pdf` when present.
- Print counts. Idempotent (upserts by primary key).

`0002_cron.sql` (applied manually in the Supabase SQL editor after setting Vault secrets — documented, not run by tests):

```sql
create extension if not exists pg_cron;
create extension if not exists pg_net;
-- Run once before this file, with real values:
--   select vault.create_secret('https://<your-app>.vercel.app', 'direct_app_url');
--   select vault.create_secret('<DIRECT_CRON_SECRET>', 'direct_cron_secret');
select cron.schedule('direct-tick', '*/10 * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'direct_app_url') || '/api/direct/tick',
    headers := jsonb_build_object('Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'direct_cron_secret'), 'Content-Type', 'application/json'),
    body := '{}'::jsonb,
    timeout_milliseconds := 125000
  );
$$);
```

Config/docs:
- `next.config.ts`: `outputFileTracingExcludes: { "/*": ["./.direct/**/*", "./research/**/*"] }`.
- `.env.example`: add the seven new variables with Ukrainian comments in the file's existing style; remove `DIRECT_DATA_DIR` mentions.
- `README.md`: a «Direct на Vercel + Supabase» section with numbered setup: create Supabase project → run `0001_direct.sql` in SQL editor → set Vercel env (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DIRECT_CRON_SECRET`, `DIRECT_OWNER_SECRET`, `DIRECT_WORKER_TOKEN`, `GITHUB_DISPATCH_TOKEN`, `GITHUB_REPO`) → deploy → `npm run direct:migrate` locally with the same Supabase env → create Vault secrets and run `0002_cron.sql` → add GitHub repo secrets `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` → open the Direct tab and log in. Plus budget notes (Hobby limits, intervals).
- `docs/direct-monitoring.md`: rewrite the first sections to describe server-side ticks, intervals, login, worker for auto-apply only, MCP via Supabase, full scan via ticks + tab pump, startups via GitHub Actions. Remove all `.direct/`, loopback, `worker_start` and «комп'ютер має бути ввімкнений» statements (except for the auto-apply worker).
- [ ] **Commit** — `Add Supabase data migration, cron schedule and setup docs`

---

### Task 11: Remove leftovers

**Model:** Haiku. **Files:** whatever `grep` finds.

- [ ] `grep -rn "DATA_DIR\|state\.json\|access\.key\|write\.lock\|worker_start\|direct_access\|startupList\|douSlugs\|process.env.VERCEL" src scripts research docs/direct-monitoring.md README.md` — every hit in runtime code must be gone; docs hits only where they describe the migration from `.direct/`.
- [ ] `scripts/direct/start-full-scan.mjs`, `scripts/direct/check-cards.mjs`, `scripts/direct/smoke.mjs`: delete those that only made sense for the local loopback app (read each first; keep `smoke.mjs` if it tests the apply form fixture only).
- [ ] **Commit** — `Remove local-only Direct store leftovers`

---

### Task 12: Full verification (Opus, not delegated)

- [ ] `scripts/direct/test-sql.sh` → `SQL tests passed`
- [ ] `npm test` → all green
- [ ] `npm run lint` → no errors
- [ ] `npx tsc --noEmit` → no errors
- [ ] `npm run build` → succeeds; check the build output lists `/api/direct/tick`
- [ ] Code review of the whole diff against the spec (spec coverage, auth on every route, no `db.ts` import in client components: `grep -rn "lib/direct/db\|lib/direct/monitor\|lib/direct/auth" src/components`)
- [ ] With the owner's Supabase project: apply `0001`, run `npm run direct:migrate`, deploy a Vercel preview with env, `curl -X POST -H "Authorization: Bearer $DIRECT_CRON_SECRET" <preview>/api/direct/tick`, check `direct_tick_log` and `direct_jobs` rows, log in on the preview, mark a job viewed, confirm the revision poll updates the UI.
