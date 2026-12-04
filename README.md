# Job Search Next

[![CI](https://github.com/KhomenkoSerhii/Job-Search/actions/workflows/ci.yml/badge.svg)](https://github.com/KhomenkoSerhii/Job-Search/actions/workflows/ci.yml)

A self-hosted job search toolkit that finds frontend jobs in four ways and
tracks what you do with them:

- **Google X-ray search** over 16 ATS platforms and job boards (Ashby, Lever,
  Greenhouse, Teamtailor, Personio, Workday, LinkedIn…), with EU domains and
  per-platform date limits.
- **Direct API fetch** from 7 ATS platforms and 7 job boards, with filters,
  cross-source deduplication and AI scoring.
- **Direct monitor**: about 2,800 company career sites are checked on the
  server every 10 minutes, even when the browser is closed.
- **Startups**: a separate lane for startup job pages, refreshed weekly.
- **Inbox**: one list with a detail panel over matches (React and AI-native roles), all remote
  engineering roles and startups; keyboard triage, hide with undo, cover letters.
  Vacancies are classified by role, seniority, region, salary and stack.

Applications go through a kanban board (mini-CRM), a Telegram digest with
inline triage buttons, and an optional local worker that fills application
forms.

UI is bilingual (English / Ukrainian), with a light "glass" and a dark
"bento" theme, a configurable accent colour and animated tab transitions.

**🔗 Live demo:** https://job-search-ruddy-ten.vercel.app/

| Google search | Jobs | Direct monitor | Board |
|---|---|---|---|
| ![Google search tab](docs/screenshots/google-light.png) | ![Jobs tab](docs/screenshots/jobs-light.png) | ![Direct monitor tab](docs/screenshots/direct-light.png) | ![Board tab](docs/screenshots/board-light.png) |
| ![Google search tab, dark theme](docs/screenshots/google-dark.png) | ![Jobs tab, dark theme](docs/screenshots/jobs-dark.png) | ![Direct monitor tab, dark theme](docs/screenshots/direct-dark.png) | ![Board tab, dark theme](docs/screenshots/board-dark.png) |

- 🔌 **14 direct sources**: 7 ATS platforms (Ashby, Lever, Greenhouse,
  Workable, SmartRecruiters, BambooHR, Workday) and 7 job boards (Remotive,
  RemoteOK, Arbeitnow, Jobicy, HN "Who is hiring", DOU, Djinni)
- 📡 **Direct monitor**: Supabase `pg_cron` calls a Vercel function every
  10 minutes; it scans company sources in batches under a time budget and
  flags new React matches
- 🤖 **AI scoring and cover letters** via Groq, grounded in your candidate
  profile
- 📬 **Telegram digest**: scheduled summaries with inline ⭐/🙈/📨 triage
  buttons, per-user filters and follow-up reminders
- 🗂️ **Kanban board**: drag-and-drop application statuses
- 🌍 **i18n**: English / Ukrainian, auto-detected from the browser
- 📱 **PWA**: installable from a phone home screen

## Architecture

```mermaid
flowchart LR
  UI["Browser<br/>Next.js 16 · React 19"]

  subgraph Vercel["Vercel · Hobby · dub1"]
    API["Route handlers<br/>/api/jobs · /api/direct · /api/ai-score"]
    TICK["/api/direct/tick"]
    CRON["Vercel Cron<br/>3× daily digest"]
  end

  subgraph Supabase["Supabase · Postgres 17 · eu-west-1"]
    PGCRON["pg_cron<br/>every 10 min"]
    DB[("direct_* tables<br/>RLS + RPCs")]
    CV[("Storage<br/>CV PDF")]
  end

  KV[("Upstash KV<br/>statuses, settings")]
  SRC["ATS APIs, job boards,<br/>career pages"]
  LLM["Groq LLM"]
  TG["Telegram bot"]
  GHA["GitHub Actions<br/>weekly startups refresh"]
  WORKER["Local Playwright worker<br/>(optional auto-apply)"]

  UI --> API
  API --> SRC
  API --> KV
  API --> LLM
  API --> DB
  API --> CV
  PGCRON -- "HTTP + Bearer secret" --> TICK
  TICK --> SRC
  TICK --> DB
  CRON --> TG
  GHA --> DB
  WORKER -- "worker token" --> API
```

- **Browser tabs** (Google, Jobs, Board) keep their state in `localStorage`;
  with Upstash KV configured, statuses and settings sync across devices.
- **Direct monitor** state lives only in Supabase. All tables have RLS on and
  no policies: the app reaches them through security-definer RPCs (such as `direct_inbox`) that only
  the service role can call, so the browser never holds a database key.
- **Ticks** are leased per lane (main, startups), so two runs never scan the
  same batch; each tick stops at an 80-second budget.
- **CI**: lint, type check, unit tests, a production build and Playwright
  E2E tests (including an axe accessibility scan) run on every pull request (`.github/workflows/ci.yml`).

## Stack

Next.js 16 (App Router, `src/`), React 19, TypeScript strict, Tailwind CSS v4,
Radix UI, `motion`, `@dnd-kit`, TanStack Query, Zod, Supabase (`@supabase/supabase-js`),
`groq-sdk`, Vitest with jsdom, Playwright. Fetchers use native `fetch`.

## Local development

```bash
npm install
npm run dev
```

Open http://localhost:3000. Four sections, each with sub-views (`?tab=<section>&view=<view>`):
Inbox (Matches, Engineering, Startups), Search (Google query builder, Jobs, Threads),
Board (Kanban, Applications) and Monitor. Resources (curated links) opens as a dialog from the header.

Unit tests for the pure logic (`src/lib`):

```bash
npm test
```

Playwright E2E tests against a production build on port 3100: every tab
opens without runtime errors, tab switching, the Google query builder
(keywords, platform selection), dragging cards between Board columns, and
an axe-core WCAG 2.2 A/AA scan of every tab and modal in light and dark
themes:

```bash
npx playwright install chromium   # once
npm run build
npm run test:e2e
```

Type check and production build:

```bash
npx tsc --noEmit
npm run build
```

The same four checks (lint, type check, unit tests, build) run in GitHub
Actions on every pull request and on pushes to `main`
(`.github/workflows/ci.yml`).

## API routes (server-side, no CORS proxy needed)

- `POST /api/jobs` — body `{ companies: string[], boards: string[] }`, where
  `companies` are `platform:slug` strings (e.g. `"ashby:clickup"`,
  `"workday:tenant.wd5/SiteName"`) and `boards` are board names (`remotive`,
  `remoteok`, `arbeitnow`, `jobicy`, `hnhiring`, `dou`). Fetches everything in
  parallel (`Promise.allSettled`) and deduplicates; a failing source lands in
  `errors` without breaking the rest. `maxDuration` 60s.
- `GET /api/probe?name=<company>` — tries the company name as a slug across
  ashby/lever/greenhouse/workable/smartrecruiters and reports where it was
  found and how many openings it has.
- `GET /api/cron` — scheduled collection (Vercel Cron, see `vercel.json`):
  fetches the default/configured companies + boards, filters (remote-only,
  Ukraine/Poland/Europe/EMEA/Remote regions, freshness ≤ 2 days, keywords),
  and — if Telegram credentials are configured — sends messages. Without KV:
  one summary message. With KV: one message per *new* job with inline status
  buttons, plus follow-up reminders. Always responds `{ matched: Job[] }`.
- `GET/PUT /api/state` — status/seen sync via KV (see below). Without KV:
  `{ enabled: false }`.
- `POST /api/telegram` — Telegram webhook for the status buttons (see below).
  Without `TELEGRAM_WEBHOOK_SECRET`: 404.
- `POST /api/ai-score` — AI job scoring via Groq (see below). Without
  `GROQ_API_KEY`: 503.
- `GET/POST /api/settings` — settings status and per-user config (Telegram
  bot, candidate profile, personal digest filters) managed from the UI.
- `POST /api/cover-letter` — AI cover-letter generation via Groq (see
  below). Without `GROQ_API_KEY`: 503.

BambooHR and Workday are fetched directly on the server — CORS is not a
concern for server-side fetch.

## Deploying to Vercel

Option 1 — CLI:

```bash
npm i -g vercel
vercel
vercel --prod
```

Option 2 — import the git repository at https://vercel.com/new (the `Next.js`
framework preset is detected automatically).

After deploying, add the environment variables (Project Settings →
Environment Variables) — see the table below. `vercel.json` ships three cron
schedules for `/api/cron` (07:00 / 12:00 / 17:00 UTC). Note: the Vercel Hobby
plan runs cron jobs at most once per day — either keep a single schedule
there or trigger the endpoint externally (e.g. cron-job.org with the
`Authorization: Bearer <CRON_SECRET>` header).

### Environment variables

| Variable | Required | Description |
|----------|----------|-------------|
| `TELEGRAM_BOT_TOKEN`  | no | Bot token from @BotFather. Without it `/api/cron` just returns JSON, nothing is sent. Alternative: configure via the UI (⚙️); UI-saved values take precedence over env. |
| `TELEGRAM_CHAT_ID`    | no | Chat/channel ID for the digest. Alternative: configure via the UI (⚙️); UI-saved values take precedence over env. |
| `CRON_SECRET`         | yes, for the digest | `/api/cron` requires `Authorization: Bearer <CRON_SECRET>`; without it the route refuses everyone. Vercel Cron sends this header automatically. |
| `CRON_COMPANIES`      | no | Comma-separated `platform:slug` list for the cron run. Defaults to a sample set (ashby: clickup/linear/openai/supabase/elevenlabs, lever: spotify/palantir/binance, greenhouse: gitlab/duolingo, workable: netguru). |
| `CRON_BOARDS`         | no | Comma-separated board list for the cron run. Default: `remotive, arbeitnow`. |
| `CRON_KEYWORDS`       | no | Comma-separated cron filter keywords. Default: `frontend, front-end, react, typescript, fullstack, full stack`. |
| `KV_REST_API_URL`     | no | Vercel KV / Upstash Redis REST URL. Enables sync (`/api/state`), cron new-job detection, Telegram buttons, and per-user settings. |
| `KV_REST_API_TOKEN`   | no | KV REST API token. |
| `TELEGRAM_WEBHOOK_SECRET` | no | Secret for the `/api/telegram` webhook (`x-telegram-bot-api-secret-token`). Without it the route responds 404. |
| `GROQ_API_KEY`        | no | Groq API key for `/api/ai-score` and `/api/cover-letter`. Without it both routes respond 503. |
| `AI_SCORE_MODEL`      | no | Groq model for AI scoring and cover letters. Default `openai/gpt-oss-120b`. |
| `AI_RATE_LIMIT`       | no | Daily limit for AI requests (`/api/ai-score`, `/api/cover-letter`) per identity (uid, or IP when uid is absent) per route bucket. Default `20`. With KV: a Redis counter (`INCR` + `EXPIRE` ~25h). Without KV: a weak in-memory fallback (per-lambda-instance, resets on cold start). Over the limit → `429`. |
| `NEXT_PUBLIC_FEEDBACK_URL` | no | URL for the «💬» navbar button and the "Report an issue" link in ⚙️ → Help. Default: the repo's GitHub Issues page. |
| `NEXT_PUBLIC_TIP_URL` | no | URL for the "☕ Buy me a coffee" link in ⚙️ → Help. Shown only when set. |

Copy `.env.example` to `.env.local` for local development.

## State sync (Vercel KV / Upstash Redis)

`/api/state` (`GET`/`PUT`) syncs job statuses (mini-CRM) and the "already
seen" list across devices/browsers through KV. Setup:

1. In the Vercel dashboard → project → Storage → add **Upstash Redis**
   (REST-compatible; the classic Vercel KV integration works too).
2. The integration sets `KV_REST_API_URL` and `KV_REST_API_TOKEN`
   automatically (Project Settings → Environment Variables).
3. Without KV, `/api/state` returns `{ enabled: false }` and the client keeps
   using local `localStorage` — nothing breaks.

The same KV also powers `/api/cron`: exact new-job detection between runs
(instead of the approximate "published ≤ 2 days"), per-job messages with
inline status buttons (⭐/🙈/📨), and follow-up reminders driven by
`followupAt` on statuses.

## Multi-user mode (for testers)

A single deployment can be shared with multiple testers — each browser gets
its own space: its own job statuses/seen list, its own Telegram bot
(configured via ⚙️), and its own cron digest. No logins/passwords —
identification is an anonymous `uid`:

- On first load the client generates `crypto.randomUUID()` and stores it in
  `localStorage` (`jobSearchBuilder.uid`). All `/api/state` and
  `/api/settings` requests send it in the `x-user-id` header.
- The server validates the header (`/^[a-zA-Z0-9-]{8,64}$/`) and namespaces
  KV keys as `jss:u:{uid}:...` — separate statuses, seen list, Telegram
  config, and cron-seen per user.
- **Clearing the browser's `localStorage` yields a fresh space** (old data
  stays in KV under the old uid but is no longer reachable).
- The registry of known uids (`jss:users`) is capped at 200 entries — a
  simple guard against unbounded KV growth. Beyond the cap a new uid still
  works (its state is stored fine), but the cron won't see it (no digest).
- Requests **without** an `x-user-id` header (or with an invalid one) operate
  on the legacy "owner" keys (`jss:statuses`, `jss:seen`, `jss:config`, …) —
  backward compatibility with earlier phases. **The `TELEGRAM_BOT_TOKEN` /
  `TELEGRAM_CHAT_ID` env vars apply to the owner space only** — other users
  configure their own bot via ⚙️ (requires KV).
- `/api/jobs`, `/api/ai-score`, `/api/probe` remain stateless and are not
  personalized.

## Telegram bot via the UI (no env needed)

Instead of `TELEGRAM_BOT_TOKEN`/`TELEGRAM_CHAT_ID` env vars, the bot can be
configured inside the app: ⚙️ → "Telegram bot" section → paste the token and
chat_id → Save. Requires KV (values are stored in the per-user config). The
token is validated with a `getMe` call before saving and is never returned by
any API response (write-only). Saving an empty value deletes the field.
UI-saved (KV) config takes precedence; env vars act as the owner's default —
`GET /api/settings` reports both flags (`telegram.env`, `telegram.kvConfig`)
plus a masked `chatIdMasked` of the active chat id.

The settings modal also contains a step-by-step "How to create a bot" guide
(BotFather → token → @userinfobot → webhook registration command).

## Telegram webhook (status buttons)

For the buttons under cron messages (`⭐ Interested` / `🙈 Hide` /
`📨 Applied`) to actually update job statuses, register a webhook for
`/api/telegram`:

```bash
curl -X POST "https://api.telegram.org/bot<TOKEN>/setWebhook" \
  -H "Content-Type: application/json" \
  -d '{
    "url": "https://<your-deployment>.vercel.app/api/telegram",
    "secret_token": "<the same TELEGRAM_WEBHOOK_SECRET>"
  }'
```

Check the current webhook: `GET https://api.telegram.org/bot<TOKEN>/getWebhookInfo`.
Without `TELEGRAM_WEBHOOK_SECRET` the `/api/telegram` route responds 404 (the
webhook is considered disabled).

## AI job scoring

`POST /api/ai-score` (body `{ jobs: [...] }`, max 12, descriptions truncated
to 500 chars) sends jobs to Groq (`groq-sdk`, `GROQ_API_KEY`)
with structured output (`json_schema`) and returns
`{ scores: { url, score, verdict }[] }`. The candidate profile is set in the
UI — ⚙️ Settings → "Candidate profile" (not in code): it is stored in
`localStorage` (`jobSearchBuilder.profile`) and, when KV is connected, synced
via `POST /api/settings { profile }`. Without a profile (neither in the
request nor in KV) the route returns 400. Cost depends on the model
(`AI_SCORE_MODEL`); the default `openai/gpt-oss-120b` supports the structured
outputs scoring needs — `openai/gpt-oss-20b` is the lighter alternative.
Note that `gpt-oss` spends part of its budget on reasoning tokens returned in a
separate `reasoning` field. Groq counts input + `max_completion_tokens` against
its per-minute token limit (8000 TPM on the free tier), which is why the job
count and description length are capped as tightly as they are — raising them
needs a paid Groq tier. `llama-3.3-70b-versatile` has a higher limit but does
not support `json_schema`, so it cannot be used for scoring.

## Personal digest filters

Each user (owner or tester, per `x-user-id`) can override the cron digest's
keywords/regions from ⚙️ Settings — either field may be set independently;
an unset field falls back to the global default (env `CRON_KEYWORDS` /
built-in default keywords, and the built-in regions string
`Ukraine, Poland, Europe, EMEA, Remote`). Freshness (≤2 days) and
remote-only stay fixed for everyone. Saved via
`POST /api/settings { cronKeywords?, cronRegions? }` (trim, ≤500 chars,
empty string clears the field back to the default); `GET /api/settings`
reports the saved (non-default) values under `digest: { keywords, regions }`
(`null` when unset). Requires KV — without it the route-level `/api/cron`
response still uses the global env/default filters for everyone. The
top-level `{ matched }` in the `/api/cron` response always reflects the
global/env filters; per-user filtering only affects what's sent to each
user's Telegram chat.

### Per-user digest companies (`cronCompanies`)

Each user can also set a personal company list for the digest — `⚙️
Settings`, textarea of `platform:slug` entries (one per line or
comma-separated, e.g. `ashby:linear, greenhouse:gitlab`), saved via
`POST /api/settings { cronCompanies }` (trim, ≤1500 chars, max 30 valid
entries — invalid platform/slug pairs are silently dropped from the count,
but a request over the 30-entry limit is rejected with `400`; empty string
clears it back to "see everything"). `GET /api/settings` reports the saved
value under `digest.companies` (`null` when unset).

`/api/cron` fetches once for everyone, same as before, but the fetch list is
now a union: the global `CRON_COMPANIES`/default set plus every registered
user's `cronCompanies`, deduplicated, capped at **100 companies total** for
the fetch (overflow beyond the cap is logged and ignored — the fetch doesn't
grow unbounded as more users add companies). Per user in the digest loop:
if they have `cronCompanies` set, their digest is narrowed to jobs from a
job board (boards are shared, everyone sees them) OR jobs whose company
matches one of their slugs — matched best-effort by comparing the job's
`company` (lowercased) against the slug (lowercased, also tried with `-`
replaced by a space), or by the job's `url` containing the slug. Users
without `cronCompanies` see everything, exactly as before.

## AI cover letters

`POST /api/cover-letter` (body `{ title, company, description?, url?, lang?
("uk"|"en", default "en") }` + `x-user-id` header) generates a ~200–280 word
cover letter with Groq, grounded only in the candidate profile and the job
description (no invented achievements). Profile resolution:
`body.profile` → the saved KV profile (`getProfile`) → 400 if neither is set.
`description` is truncated to 3000 chars. Uses the same model as AI scoring
(`AI_SCORE_MODEL`, default `openai/gpt-oss-120b`) but as free text (no
structured output). Without `GROQ_API_KEY`: 503. Returns `{ letter: string }`.

## Access: the whole app is private

`src/proxy.ts` runs on the server before every page and route. Without the owner
cookie (set by logging in with `DIRECT_OWNER_SECRET` on `/login`), pages redirect
to `/login` and API routes answer `401`, so neither the app's HTML nor any data is
served. Open without the key: `/login`, its endpoint `/api/direct/login`, icons
and `robots.txt`. Machine callers pass only with their own secret header, which the
route checks again: Vercel Cron (`CRON_SECRET`), the Supabase cron tick
(`DIRECT_CRON_SECRET`), the apply worker (`DIRECT_WORKER_TOKEN`) and the Telegram
webhook (`TELEGRAM_WEBHOOK_SECRET`). With `DIRECT_OWNER_SECRET` unset nothing but the
login page is reachable. Rules: `src/lib/app-gate.ts`; tests: `e2e/auth.spec.ts`.

## Direct на Vercel + Supabase

Вкладка Direct (моніторинг вакансій компаній) працює повністю на Vercel + Supabase: комп'ютер вмикати не потрібно. Тіки запускає pg_cron у Supabase, дані та CV лежать у Supabase, список стартапів оновлює GitHub Actions. Детальніше: [`docs/direct-monitoring.md`](docs/direct-monitoring.md).

Налаштування:

1. Створи проєкт на [supabase.com](https://supabase.com) і візьми `SUPABASE_URL` та `service_role`-ключ (Project Settings → API).
2. У SQL editor виконай `supabase/migrations/0001_direct.sql`.
3. У Vercel (Project Settings → Environment Variables) задай `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `DIRECT_CRON_SECRET`, `DIRECT_OWNER_SECRET`, `DIRECT_WORKER_TOKEN`, `GITHUB_DISPATCH_TOKEN`, `GITHUB_REPO` (опис у `.env.example`).
4. Задеплой застосунок.
5. Локально, з тими самими Supabase-змінними в `.env`, виконай `npm run direct:migrate`: він переносить `.direct/state.json` і `.direct/resume.pdf` у Supabase (ідемпотентно; `--dry-run` лише друкує кількості). Якщо `.direct/` немає, база наповнюється з `research/`.

   > **Увага:** `npm run direct:migrate` запускай один раз, до ввімкнення розкладу pg_cron (крок 6). Повторний запуск пізніше перезапише в Supabase статуси known/viewed/closed і статуси заявок старим локальним станом із `.direct/`.
6. У SQL editor створи Vault-секрети й виконай `supabase/migrations/0002_cron.sql`:
   ```sql
   select vault.create_secret('https://<твій-застосунок>.vercel.app', 'direct_app_url');
   select vault.create_secret('<DIRECT_CRON_SECRET>', 'direct_cron_secret');
   ```
7. У GitHub repo secrets додай `SUPABASE_URL` і `SUPABASE_SERVICE_ROLE_KEY` (їх використовує `.github/workflows/startups-refresh.yml`). Воркфлоу має існувати в гілці `main`, інакше кнопка «Оновити список стартапів» у UI не зможе його запустити.
8. Відкрий застосунок і увійди з `DIRECT_OWNER_SECRET`: без нього весь сайт закритий.

Автоподача працює лише через локальний worker: `DIRECT_APP_URL` і `DIRECT_WORKER_TOKEN` у `.env`, потім `npm run direct:worker`.

Важливі налаштування:

- Увімкни **Fluid compute** у Vercel (Project Settings → Functions). Без нього Hobby обмежує функції 60 секундами, і `maxDuration = 120` для тіку не спрацює.
- pg_cron має звертатися до production-домену, який не закритий **Deployment Protection** (інакше запит `/api/direct/tick` отримає 401 від Vercel). Значення `direct_app_url` у Vault: саме цей домен.
- У Supabase (Settings → API) `Max rows` має лишатися не меншим за 1000: `pageAll` у `src/lib/direct/db.ts` читає сторінками по 1000 рядків.
- `0002_cron.sql` створює розширення як у документації Supabase: `pg_cron` у схемі `pg_catalog`, `pg_net` у схемі `extensions`.
- Резюме: PDF до 4 MB (Vercel відхиляє тіла запитів понад 4.5 MB).

Бюджет безкоштовних планів:

- Vercel Hobby: 360 GB-год пам'яті та 4 год CPU на місяць. Тік іде кожні 10 хвилин і обмежений 80 секундами роботи (`maxDuration = 120`). ATS і стартап-джерела перевіряються кожні `intervalMinutes` (за замовчуванням 30, дозволено 10..1440), HTML-сторінки та DOU-фолбек раз на 12 годин.
- Supabase Free: 500 MB бази та 5 GB egress. Вкладка кожні 15 с питає лише лічильник ревізії і завантажує знімок (без описів вакансій) тільки коли ревізія змінилась; повний опис вантажиться при відкритті вакансії.
- SQL-тести схеми: `npm run test:sql` (потрібен локальний PostgreSQL; `0002_cron.sql` тестами не застосовується).

## Adding a company / platform

- A company on an already supported ATS: just add a `platform:slug` line to
  the companies textarea on the «⚡ Jobs» tab (e.g. `ashby:notion`). The slug
  is usually part of the company's careers page URL. Use CompanyProbe
  ("🔍 Find ATS") to detect the platform from a company name.
- A new ATS platform: add `src/lib/fetchers/<platform>.ts` exporting
  `async (slug: string) => Job[]`, register it in `ATS` in
  `src/lib/fetchers/index.ts`, and add the name to the `AtsSource` type
  (`src/lib/types.ts`).
- A new job board: same, but `async () => Job[]`, registered in `BOARDS`,
  type `BoardSource`.

All fetchers: User-Agent `Mozilla/5.0 (job-search-next)`, 15s timeout
(`AbortSignal.timeout(15000)`), `description` is plain text (HTML stripped
without DOM, via regex) truncated to 5000 chars, `id = "${source}:${url}"`.

## Architecture docs

Phase-by-phase specifications (types, API contracts, KV schema) live in
[`docs/`](docs/).

## License

MIT — see [LICENSE](LICENSE).
