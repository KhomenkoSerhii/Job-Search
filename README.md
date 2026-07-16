# Job Search Next

A self-hosted job search toolkit: a Google X-ray query builder for ATS platforms
plus direct job fetching from Ashby / Lever / Greenhouse / Workable /
SmartRecruiters / BambooHR / Workday and job boards (Remotive, RemoteOK,
Arbeitnow, Jobicy, HN "Who is hiring", DOU) — with filters, cross-source
deduplication, application statuses (mini-CRM), stats, AI-powered job scoring,
and a Telegram digest with inline triage buttons, delivered via Vercel Cron.

UI is bilingual (English / Ukrainian, auto-detected from the browser) with a
light/dark/auto theme and configurable accent color.

## Stack

Next.js (App Router, `src/`), TypeScript strict, Tailwind CSS, vitest.
Minimal dependencies — native `fetch` everywhere; the only runtime dependency
beyond Next/React is `@anthropic-ai/sdk` (AI scoring).

## Local development

```bash
npm install
npm run dev
```

Open http://localhost:3000. Tabs: «🔎 Google search» (query builder),
«⚡ Jobs» (direct API fetch), «📊 Stats».

Unit tests for the pure logic (`src/lib`):

```bash
npm test
```

Type check and production build:

```bash
npx tsc --noEmit
npm run build
```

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
- `POST /api/ai-score` — AI job scoring via Claude (see below). Without
  `ANTHROPIC_API_KEY`: 503.
- `GET/POST /api/settings` — settings status and per-user config (Telegram
  bot, candidate profile) managed from the UI.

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
| `CRON_SECRET`         | no (recommended in prod) | If set, `/api/cron` requires `Authorization: Bearer <CRON_SECRET>`. Vercel Cron sends this header automatically. |
| `CRON_COMPANIES`      | no | Comma-separated `platform:slug` list for the cron run. Defaults to a sample set (ashby: clickup/linear/openai/supabase/elevenlabs, lever: spotify/palantir/binance, greenhouse: gitlab/duolingo, workable: netguru). |
| `CRON_BOARDS`         | no | Comma-separated board list for the cron run. Default: `remotive, arbeitnow`. |
| `CRON_KEYWORDS`       | no | Comma-separated cron filter keywords. Default: `frontend, front-end, react, typescript, fullstack, full stack`. |
| `KV_REST_API_URL`     | no | Vercel KV / Upstash Redis REST URL. Enables sync (`/api/state`), cron new-job detection, Telegram buttons, and per-user settings. |
| `KV_REST_API_TOKEN`   | no | KV REST API token. |
| `TELEGRAM_WEBHOOK_SECRET` | no | Secret for the `/api/telegram` webhook (`x-telegram-bot-api-secret-token`). Without it the route responds 404. |
| `ANTHROPIC_API_KEY`   | no | Anthropic API key for `/api/ai-score`. Without it the route responds 503. |
| `AI_SCORE_MODEL`      | no | Model for AI scoring. Default `claude-opus-4-8`. |
| `BASIC_AUTH`          | no | `user:pass` — basic auth for the whole app except `/api/cron` and `/api/telegram`. |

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

`POST /api/ai-score` (body `{ jobs: [...] }`, max 25, descriptions truncated
to 1200 chars) sends jobs to Claude (`@anthropic-ai/sdk`, `ANTHROPIC_API_KEY`)
with structured output (`json_schema`) and returns
`{ scores: { url, score, verdict }[] }`. The candidate profile is set in the
UI — ⚙️ Settings → "Candidate profile" (not in code): it is stored in
`localStorage` (`jobSearchBuilder.profile`) and, when KV is connected, synced
via `POST /api/settings { profile }`. Without a profile (neither in the
request nor in KV) the route returns 400. Cost depends on the model
(`AI_SCORE_MODEL`); the default `claude-opus-4-8` is the highest quality —
set `claude-haiku-4-5` to reduce cost.

## Basic auth / deployment protection

`src/middleware.ts` checks `Authorization: Basic ...` against the
`BASIC_AUTH` env (`user:pass`) for the whole app except `/api/cron` and
`/api/telegram` (they have their own secrets). Without `BASIC_AUTH` the
middleware is a no-op. On Vercel, **Deployment Protection** (Project
Settings → Deployment Protection) is an alternative or addition. Note: do not
enable basic auth if you are sharing the deployment with testers.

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
