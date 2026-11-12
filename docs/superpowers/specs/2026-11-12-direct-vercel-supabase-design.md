# Direct monitor on Vercel + Supabase

## Problem
DIRECT WATCH only runs locally. State is `.direct/state.json` (7.9 MB: 2797
sources, 948 jobs, 16k baseline entries), writes are serialised with a
`mkdir write.lock`, the scanner is a detached `node scripts/direct-worker.mjs`
loop spawned by `/api/direct`, the CV and owner token live in `.direct/`, and
`/api/direct` throws when `process.env.VERCEL` is set. None of this works on
Vercel: the filesystem is read-only, `/tmp` is per-instance, background processes
do not exist.

Goal: the scanner runs on the deployed app without a computer switched on;
the owner uses the Direct tab from any device.

## Constraints
- **Vercel Hobby.** Native cron is daily-only, so the trigger is Supabase.
  Monthly budget: 360 GB-h provisioned memory (2 GB functions → ~180 instance-
  hours, ~6 h/day for everything), 4 h active CPU, function max 300 s.
- **Supabase Free.** 500 MB database, 5 GB egress/month, pause after a week of
  inactivity (the cron keeps it active). pg_cron + pg_net are used.
- **Single owner.** Direct is personal (CV, applications). No per-user data.
- **Upstash KV stays** for the rest of the app (statuses, Telegram callbacks,
  AI rate limits, anonymous uids). Only Direct moves to Supabase.
- **Auto-apply stays local.** Playwright does not run in Vercel functions. The
  local worker only claims applications from production and submits them.

## Decisions
- Normalised tables, not one jsonb document (8 MB per tick would exhaust egress
  in days and blow the memory budget).
- The browser never talks to Supabase. All access goes through Next route
  handlers with the service-role key (`server-only` module). RLS is enabled on
  every table with no policies, so the anon key can read nothing.
- Multi-row atomic changes are Postgres functions called via RPC (supabase-js
  has no client transactions).

## Schema — `supabase/migrations/0001_direct.sql`
- `direct_sources`: `id text pk`, `name`, `url`, `ats`, `enabled bool`,
  `status` (`pending|ok|error|unsupported`), `grp` (`null|'startups'`), `dou`,
  `last_checked`, `next_check timestamptz`, `error`, `count int`,
  `baseline bool`, `known jsonb` (job id → job url, the baseline map),
  `full_scan text` (`null|pending|ok|error|skipped`, this source's progress in
  its lane's current full scan). Indexes: `(grp, enabled, next_check)`,
  `(grp, full_scan)`.
- `direct_jobs`: `id text pk`, `source_id fk → direct_sources on delete cascade`,
  `company`, `title`, `url`, `apply_url`, `description`, `locations text[]`,
  `remote`, `published`, `first_seen`, `last_seen`, `updated_at`, `is_new`,
  `closed`, `viewed`, `match jsonb`, `match_kind text` (copy of `match->>kind`,
  indexed, so the feed query skips `skip` rows without reading jsonb).
- `direct_applications`: `id text pk`, `job_id text unique fk`, `dispatch`,
  `status`, `created_at`, `updated_at`, `message`, `fields text[]`,
  `answers jsonb`, `proof`.
- `direct_settings`: singleton (`id = 1` check): `settings jsonb`,
  `candidate jsonb`, `resume_name`, `worker_heartbeat`, `worker_mode`,
  `last_scan`, `startups_refresh jsonb`, `total_catalog int`.
- `direct_lanes`: `lane text pk` (`main|startups`), `lease_id uuid`,
  `lease_until timestamptz`, `full_scan jsonb` (`{id,status,startedAt,finishedAt}`;
  per-source progress is `direct_sources.full_scan`).
- `direct_tick_log`: `id bigserial`, `at`, `lane`, `checked int`, `errors int`,
  `new_jobs int`, `duration_ms int`, `note text`. A trigger or the tick itself
  keeps the last 300 rows. Replaces `worker.log`.
- Storage: private bucket `direct`, object `resume.pdf`.

RPC functions (`security definer`, `search_path` fixed, executable only by
`service_role`):
- `direct_claim_lease(lane, lease_id, seconds)` → bool. Takes the lease when
  `lease_until < now()` or it is already ours.
- `direct_release_lease(lane, lease_id)`.
- `direct_apply_source_result(payload jsonb)`: in one transaction updates the
  source row (status, error, next_check, count, baseline, known, full_scan),
  upserts its jobs, closes the jobs listed as closed, optionally inserts queued
  applications, and finishes the lane's full scan when no `pending` source is
  left. The TypeScript side computes the payload; SQL only applies it.
- `direct_full_scan(lane, action)` for `start|pause|resume`, mirroring
  `fullScanAction`: on start disables autoApply, deletes the lane's jobs without
  applications and not viewed, resets the lane's baselines, marks enabled
  sources `pending`.
- `direct_claim_application()`, mirroring `claim()` (stale processing →
  needs_input/uncertain, daily limit, candidate completeness, 30-minute
  freshness check).

## Code layout
- `src/lib/direct/db.ts`: Supabase client from `SUPABASE_URL` +
  `SUPABASE_SERVICE_ROLE_KEY`, and a repository with one
  function per operation the app needs (`dueSources`, `applySourceResult`,
  `claimLease`, `releaseLease`, `snapshot`, `setViewed`, `updateSettings`,
  `updateCandidate`, `setSourceEnabled`, `enqueueApplication`, `cancel`,
  `saveAnswers`, `applyWorkerResult`, `claimApplication`, `fullScan`,
  `upsertStartups`, `logTick`, `resumeUpload`, `resumeSignedUrl`). Nothing
  else imports supabase-js. It uses only relative `.ts` imports (no `@/`
  alias, no `server-only`) so the Node scripts (MCP, migration, startups
  collector) can import it via type stripping, as `scripts/direct-mcp.mjs`
  already does with `mcp.ts`. The key is never `NEXT_PUBLIC_`, and no client
  component imports `db.ts`.
- `src/lib/direct/scan-core.ts`: pure functions extracted from `monitor.ts`
  (match fetched jobs, diff against `known`, compute closes, next_check
  backoff, which jobs queue applications). Unit-tested without a database.
- `src/lib/direct/monitor.ts`: orchestration only (`tick`, `scanSource`),
  calling `scan-core` and `db`.
- `store.ts` filesystem code, `write.lock`, `access.key`, `spawn`, loopback and
  Origin checks, and the `VERCEL` guard are deleted. `store.ts` keeps only pure
  helpers (`idFor`, `canonical`, `atsUrl`) or they move to `ids.ts`.
- `research/ua-companies/companies.json` is no longer read at runtime;
  `initial()` logic moves into the seed script. `outputFileTracingExcludes`
  also excludes `research/**`.

## Scanning
- `POST /api/direct/tick` with `Authorization: Bearer $DIRECT_CRON_SECRET`.
  `maxDuration = 120`.
- pg_cron every 10 min: `net.http_post` to the production URL with that header
  (URL and secret stored in Supabase Vault, set by
  `supabase/migrations/0002_cron.sql` template + README step).
- A tick runs both lanes in parallel. Per lane: claim lease (150 s) → select
  sources: `full_scan = 'pending'` first when the lane's full scan is running,
  otherwise enabled sources with `next_check <= now()` or null, ordered by
  `next_check nulls first`, limit 40 → fetch with concurrency 6, per-source
  deadline 25 s (down from 90 s), no new source started after 80 s of tick time
  → each finished source is written immediately with
  `direct_apply_source_result` → release lease → `logTick`.
- Recheck intervals (budget-driven, documented in the UI):
  ATS and startup sources: `settings.intervalMinutes` (default 30, min 10);
  HTML career pages and DOU fallback: 12 h; errors keep today's backoff
  (network 1 h, unsupported 24 h).
- Full scan uses the same ticks. While a full scan runs and the Direct tab is
  open, the tab calls the owner tick endpoint every 15 s (same code path,
  owner cookie instead of cron secret), skipped while a lease is held.
- "Перевірити" on one source runs `scanSource(id)` inside the request (one
  source, under the per-source deadline), without creating applications.
- `monitoring = false` makes the tick return immediately.

## Startups refresh
`research/startups/collect.mjs` runs up to ~22 minutes, far beyond a Vercel
function. It moves to GitHub Actions:
- `.github/workflows/startups-refresh.yml`: `workflow_dispatch` + weekly
  `schedule`; runs `node research/startups/collect.mjs --supabase` with repo
  secrets `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`.
- With `--supabase` the script writes `startups_refresh = {status:'running'}`
  at start, upserts rows with `grp = 'startups'` at the end (removed startups
  are disabled, not deleted, so applications survive), then writes
  `{status:'done', count}` or `{status:'error', error}`. Without the flag it
  still writes `startups.json` as today.
- The `startups_refresh` action calls the GitHub API
  `POST /repos/{GITHUB_REPO}/actions/workflows/startups-refresh.yml/dispatches`
  with `GITHUB_DISPATCH_TOKEN` (fine-grained PAT, Actions: write on this repo
  only) and sets `startups_refresh = {status:'running'}` itself, so the UI
  shows progress immediately. The existing 30-minute stale rule
  (`refreshStatus`) is raised to 40 minutes.

## Egress
The Direct tab polls every 15 s today and each poll returns every job with its
description (~5 MB). On Supabase Free that exhausts 5 GB in hours. So:
- A singleton table `direct_revision (id = 1, value bigint)` is bumped by a
  statement-level trigger on every insert/update/delete of `direct_sources`,
  `direct_jobs`, `direct_applications`, `direct_settings`, `direct_lanes`
  (a separate table, so the bump never re-fires a trigger).
- `GET /api/direct?action=version` → `{revision}`; the tab polls it every 15 s
  and loads the snapshot only when the revision changed.
- The snapshot omits `description` and `known`; `GET /api/direct?action=job&id=`
  returns one full job and the dialog loads it on open.
- The snapshot omits closed jobs older than 30 days.

## Auth
- Owner: `DIRECT_OWNER_SECRET`. `POST /api/direct/login {secret}` compares in
  constant time and sets an httpOnly, Secure, SameSite=Strict cookie
  `direct_owner` = HMAC-SHA256(secret, "direct-owner-v1"), path `/api/direct`,
  30 days. Every Direct route except `tick` (cron secret) and worker actions
  requires it. `POST /api/direct/logout` clears it. The Direct tab shows a
  login form on 401.
- Worker: `Authorization: Bearer $DIRECT_WORKER_TOKEN` for `claim`, `result`,
  `resume` only.
- `BASIC_AUTH` in `src/proxy.ts` stays as-is; `/api/direct` (all of it) is
  added to its exclusions like `/api/cron`, because Direct has its own auth and
  the worker's `Authorization: Bearer` header would collide with Basic auth.

## Local auto-apply worker
`scripts/direct-worker.mjs` drops scanning and the loopback check. Env:
`DIRECT_APP_URL` (production URL), `DIRECT_WORKER_TOKEN`. Loop: `claim` →
download CV via `resume` (signed URL, 60 s) to a temp file → `applyInPage` →
`result`. Heartbeat is written by `claim`. `--once` kept; `--scan-only` and
`--full-scan` removed.

## MCP server
`scripts/direct-mcp.mjs` reads and writes through supabase-js with the service
key from local `.env` (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`). Tool
names, inputs and outputs stay the same; `monitor_status` reports worker
liveness from `worker_heartbeat` and scan liveness from `last_scan`. Candidate
data is still never returned.

## Data migration
`scripts/direct/migrate-to-supabase.mjs`: reads `.direct/state.json` and
`.direct/resume.pdf`, upserts sources (with `known`), jobs, applications,
settings, lanes; uploads the CV. Idempotent (upserts by id). If no local state
exists it seeds from `research/ua-companies/companies.json` and
`research/startups/startups.json` (old `initial()` logic). Run once from the
owner's machine.

## Environment
New: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DIRECT_CRON_SECRET`,
`DIRECT_OWNER_SECRET`, `DIRECT_WORKER_TOKEN`, `GITHUB_DISPATCH_TOKEN`,
`GITHUB_REPO` (default `KhomenkoSerhii/Job-Search`). Documented in `.env.example`
and README. Removed: `DIRECT_DATA_DIR`.

## UI changes (functional only)
The visual redesign is a separate project. Here only:
- login form on 401;
- "Запустити моніторинг" becomes a monitoring on/off toggle (no worker spawn);
- status block shows last tick time, last 10 `direct_tick_log` rows, next
  expected tick, and worker heartbeat for auto-apply;
- "Сканувати зараз" calls the owner tick.

## Errors
- Ticks are idempotent; a crashed tick only leaves a lease that expires.
- A source failure is written as the source's result (status, error, backoff);
  a failed RPC leaves the source due, so the next tick retries it.
- Tick responds `{lanes:[{lane, checked, errors, newJobs, skipped:'lease'|'off'}]}`
  and always logs to `direct_tick_log`.
- Missing Supabase env → Direct routes return 503 with a clear message; the
  rest of the app is unaffected.

## Testing
- Unit (vitest): `scan-core` (diff, closes, backoff, queueing), auth cookie
  signing/verification, tick budget logic with a mocked repository and fake
  timers. Existing `monitor.test.ts` cases are ported to `scan-core`.
- One full pass at the end: `npm test`, `npm run lint`, `npx tsc --noEmit`,
  `npm run build`; apply migrations to the Supabase project; run the migration
  script; call `/api/direct/tick` on a Vercel preview with the cron secret and
  check rows in `direct_sources`, `direct_jobs`, `direct_tick_log`; open the
  Direct tab on the preview, log in, mark a job viewed.

## Out of scope
- Visual redesign, animations, moving action buttons (separate spec).
- Moving Upstash KV data to Supabase.
- Multi-user Direct.
