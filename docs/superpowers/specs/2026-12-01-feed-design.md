# Feed: every remote engineering job from the monitored sources

## Problem
The Direct monitor already fetches every vacancy of 2,797 company sources
(Greenhouse, Lever, Ashby, Workable, SmartRecruiters, JobPosting markup, DOU,
Intellias, Capgemini) every few hours. `scan-core.ts` then drops everything
`matchJob()` marks `skip`: only React/frontend matches and "review" rows are
stored. Fullstack, Node/backend, React Native and generic "Software Engineer"
roles that the owner would also apply to are thrown away after being
downloaded.

Goal: a private, filterable feed of all remote engineering vacancies from the
same sources, similar in spirit to remote-job aggregators, without scanning
any extra sites.

## Scope
- **Owner only.** Same owner cookie as Direct; not public, no SEO pages.
- **Roles:** frontend, fullstack, backend (JS/Node and general backend),
  mobile (React Native and native), generic software engineer. Not design, QA,
  DevOps, data, PM or sales.
- **Remote only.** Rows are stored only when `remote === "remote"`. Every
  region is stored; the UI filters by "open to Ukraine/Europe".
- **Out of scope:** new job sites or aggregator APIs (Remotive, Himalayas,
  WWR, RemoteOK) — a possible later stage; email alerts; public pages; LLM
  classification.

## Constraints
- **Vercel Hobby:** no extra fetching. The feed reuses the existing scan; the
  only new work per job is a pure, regex-based classification.
- **Supabase Free (500 MB):** feed rows store a description capped at 8,000
  characters; closed feed rows are deleted after 14 days.
- **Direct stays as it is.** The snapshot (`db.ts`, `.neq("match_kind",
  "skip")`), MCP, auto-apply and Telegram notifications already ignore `skip`
  rows, so feed rows never appear there.

## Data
Feed rows are ordinary `direct_jobs` rows with `match_kind = 'skip'`.

### Which jobs are stored
`scan-core.ts` today: `if (match.kind === "skip" && !previous) continue;`.
New rule: a `skip` job without a previous row is stored when
`classifyJob(...).role !== null` and `raw.remote === "remote"`; otherwise it is
dropped as before. `match` and `review` jobs are unchanged.

### Classification: `src/lib/direct/classify.ts`
`classifyJob({ title, description, locations, remote }): JobClass` — pure, never
throws, returns `null` for anything it cannot tell. Runs for every stored job
(match, review and feed).

| Field | Values | Source |
|---|---|---|
| `role` | `frontend` \| `fullstack` \| `backend` \| `mobile` \| `general` \| `null` | title keywords (frontend/react/angular/vue; full stack; backend/node/python/java/go…; mobile/ios/android/react native; "software engineer/developer") |
| `seniority` | `junior` \| `mid` \| `senior` \| `lead` \| `null` | title: intern/junior/jr; middle/mid; senior/sr; lead/staff/principal/head |
| `regions` | `text[]`: `worldwide`, `europe`, `emea`, `uk`, `us`, `americas`, `latam`, `apac`, `ukraine` | locations plus phrases: "anywhere", "worldwide", "EMEA", "CET ± N", "US only", "must reside in …", "Ukraine" |
| `open_to_ua` | `true` \| `false` \| `null` | `true` for worldwide/europe/emea/ukraine; `false` when only US/Americas/APAC/UK or the existing `location` red flag; `null` when unknown |
| `salary` | `{ min, max, currency, period }` \| `null` | `$120k–150k`, `€60,000`, `$50/hour`, `per year/annum/month/hour` |
| `stack` | `text[]` | the technology dictionary in `matching-profile.json` used by `match.ts` |

Rows whose role is `null` are never stored as feed rows; match/review rows keep
`null` fields when classification fails.

### Migration `supabase/migrations/0005_feed.sql` (additive only)
- Columns on `direct_jobs`: `role text`, `seniority text`, `regions text[] not
  null default '{}'`, `open_to_ua boolean`, `salary jsonb`, `stack text[] not
  null default '{}'`.
- `direct_apply_source_result` (the RPC that writes a source's scan result)
  accepts and stores the new fields; feed rows store `left(description, 8000)`.
- Index `direct_jobs_feed_list on direct_jobs (first_seen desc, id desc) where
  not closed and role is not null`.
- RPC `direct_feed(p_filter jsonb, p_cursor jsonb, p_limit int)` returning
  rows without `description` plus the total count; keyset pagination on
  `(first_seen, id)`. `security definer`, revoked from `anon` and
  `authenticated`, like the existing RPCs.
- RPC `direct_feed_purge()` deletes `closed` rows with `match_kind = 'skip'`,
  `last_seen < now() - 14 days`, `viewed = false` and no application; pg_cron
  runs it daily. Direct rows and applied jobs are never deleted.
- Applied once by hand in the Supabase SQL editor (never via
  `npm run direct:migrate`).

### Backfill
`scripts/direct/classify-backfill.mjs` classifies the existing rows (dry run by
default, `--apply` to write). Feed rows themselves appear as sources are
rescanned; a full scan from the UI fills the feed in one pass.

## API
`GET /api/direct/feed` — owner cookie required (401 otherwise).

Query parameters, validated with Zod (400 on bad input):
`q` (text in title/company), `role` (repeatable), `seniority` (repeatable),
`openToUa` (`1` = true or unknown), `salary` (`1` = salary known), `stack`
(repeatable), `cursor` (opaque, from the previous page).

Response: `{ jobs: FeedJob[], nextCursor: string | null, total: number }`, 50
jobs per page, newest first. `FeedJob` = id, title, company, url, applyUrl,
locations, published, firstSeen, role, seniority, regions, openToUa, salary,
stack, flags. Descriptions load on demand through the existing
`GET /api/direct?action=job&id=…`.

## UI: tab «Стрічка»
- Next to «Стартапи», a dynamic import mounted on first visit, like the other
  Direct tabs. Logged out: the existing `DirectLogin`.
- **Filters (sidebar):** search, role chips (multi), seniority, «Доступно з
  України/Європи» (on by default), «Лише з зарплатою», stack chips. Persisted
  in localStorage.
- **List:** cards with title, company, role and seniority badges, region,
  salary when known, up to 5 stack items, first-seen date. Actions: «Відкрити»
  (vacancy link), «Деталі» (description modal via `loadJob`), «★ У Борд» (adds
  the job to the Board's starred column through the shared status map).
- `useInfiniteQuery` (TanStack Query) with «Показати ще» and load-on-scroll;
  «знайдено N» above the list.
- States: loading skeleton, error banner with retry, empty state that suggests
  which filters to relax.

## Errors
- Classification is pure and total; it cannot fail a scan.
- The migration is additive; older code ignores the new columns.
- A missed purge only keeps old rows longer.

## Testing
- `classify.test.ts`: table of real titles and description snippets for role,
  seniority, regions ("US only", "EMEA", "CET ± 3h", "anywhere", "must reside
  in Canada"), salary formats and stack.
- `scan-core` tests: a remote engineering `skip` job is stored with its class;
  an office or non-engineering `skip` job is not; match/review behaviour is
  unchanged.
- API route test (mocked db): Zod validation, 401, cursor passthrough.
- `npm run test:sql` (extended to apply every migration, not only 0001):
  `direct_feed` filters and keyset cursor; the purge keeps Direct rows, viewed
  rows and applied jobs.
- UI: component test that filters become query parameters; E2E that the
  logged-out feed shows the login form; the axe scan covers the new tab.
- Manual: backfill dry run, then `--apply`; check the feed on production.
