# Phase 10 — quality pass: rate limiting, mobile, onboarding, pagination, per-user companies, remove bookmarklet

Zones: **Agent A = server** (src/lib/ratelimit.ts, src/lib/config.ts,
src/app/api/*, README, .env.example), **Agent B = client**
(src/components/*, src/app/page.tsx, src/lib/i18n/*). types.ts already
updated (`AppSettings.cronCompanies?: string`) — neither edits it.

---

## A1. Rate limit on AI routes

New `src/lib/ratelimit.ts`:
- `checkRateLimit(request, bucket: string): Promise<{ok: boolean, remaining: number}>`
- Identity: uid from `getUid(request)`; fallback to IP
  (`x-forwarded-for` first value) when uid is null.
- KV: `INCR` key `jss:rl:{bucket}:{identity}:{YYYYMMDD}` + `EXPIRE 90000` when
  the INCR result is 1 (use kvCmd; both commands, sequentially). Limit from
  env `AI_RATE_LIMIT` (default 20 per day).
- Without KV: fall back to a module-level in-memory Map (same semantics,
  per-lambda-instance — weak but better than nothing). Note this in a comment.
- Apply in `/api/ai-score` and `/api/cover-letter` AFTER the api-key check,
  BEFORE calling Anthropic: over limit → 429
  `{ error: "Ліміт AI-запитів на сьогодні вичерпано (N/день)" }`.
- README + .env.example: `AI_RATE_LIMIT` row.

## A2. Per-user digest companies

- `config.ts`: extend `saveUserConfig` with `cronCompanies?: string`
  (empty deletes); `getDigestSettings` returns it too (inline response field
  `digest.companies`). Validation in settings POST: trim, ≤1500 chars, parse
  lines/commas — max 30 valid `platform:slug` entries (400 if more).
- `cron/route.ts`: before fetching — collect the union: global env/default
  companies + every registered user's `cronCompanies` (parse, validate against
  ATS registry, cap the TOTAL fetch list at 100 companies — log/ignore
  overflow). Fetch once (as today). Per user in the loop: if the user has
  `cronCompanies`, restrict their digest to jobs whose source is a board OR
  whose company matches one of their slugs — match by comparing the job's
  `company` (lowercased) against the slug (lowercased, also try replacing `-`
  with space) OR by `job.url` containing the slug; keep it best-effort and
  documented. Users without cronCompanies see everything (as today).
- README section.

---

## B1. Remove the bookmarklet (user found it confusing)

- Delete the `bmUrl`/`bmTitle` useEffect in `src/app/page.tsx`.
- Delete the bookmarklet link/hint in SettingsModal Help section.
- Remove its i18n keys from BOTH dictionaries.

## B2. Mobile responsiveness

- **JobsTable**: on narrow screens (`md:` breakpoint) hide the `<table>` and
  render a card list instead: each card = title (link) + badges, company,
  meta row (date · salary · locations first 2), reviews links, status select +
  ✎ + 👁 buttons (bigger touch targets, ≥40px). Same data/handlers — one
  component, two render branches (`hidden md:block` table / `md:hidden` cards).
  Pagination (B4) applies to both.
- **BoardTab**: columns container `overflow-x-auto` with
  `snap-x snap-mandatory`, columns `snap-start min-w-[280px]`; the analytics
  strip wraps. Cards get slightly larger padding on touch.
- **Modals** (Settings/Job/JobView): on mobile use `inset-x-2` width and
  `max-h-[92vh]`; Settings grid collapses to 1 column (already `md:grid-cols-2`
  — verify).
- **Header/tabs**: tabs scroll horizontally on overflow instead of wrapping
  weirdly (`overflow-x-auto whitespace-nowrap` on the tab row).

## B3. Onboarding checklist

`src/components/OnboardingBanner.tsx`, rendered in page.tsx above the tabs:
- 3 steps with live checkmarks:
  1. «Заповни профіль кандидата» — done when localStorage
     `jobSearchBuilder.profile` non-empty (re-check on storage pub/sub or on
     each render);
  2. «Підключи Telegram-бота» — done when GET /api/settings →
     telegram.kvConfig || telegram.env (fetch once on mount, with x-user-id);
  3. «Завантаж вакансії» — done when localStorage `jobSearchBuilder.cache.v1`
     exists.
- Each step is clickable: 1→opens settings modal (page.tsx passes an
  onOpenSettings callback), 2→same, 3→switches to the jobs tab.
- «✕» dismiss stores `jobSearchBuilder.onboarding.v1 = {dismissed:true}`;
  banner also auto-hides forever once all 3 steps are done (store that too).
- Compact card style, accent border, works in both languages.

## B4. Pagination of the jobs table

In JobsTab/JobsTable: render first 100 rows (after filtering+sorting), footer
button «Показати ще 100 (N приховано)» increments the page size; reset to 100
when filters/sort/view change. Applies to both table and mobile cards.

## B5. Per-source load progress

Replace the single POST /api/jobs call in JobsTab `load()` with client-side
chunking: split into sequential batches — boards as one batch, companies in
chunks of 5 — each batch its own POST /api/jobs; after each, update the status
line «Завантажую… {done}/{total} джерел» and accumulate jobs. At the end run
`dedupeJobs` (import from `@/lib/filter` — it's pure/client-safe) over the
accumulated list, then proceed exactly as today (seen-diff, cache save,
breakdown). Errors accumulate across batches. Keep the button disabled during.

## B6. Digest companies field (pairs with A2)

SettingsModal, digest-filters block: textarea «Мої компанії дайджесту»
(placeholder: global default list hint + формат platform:slug, до 30),
wired to GET/POST /api/settings `digest.companies`/`cronCompanies` like the
other digest fields.

---

## i18n
All new/removed strings in BOTH uk.ts and en.ts, exact parity (currently 271).

## Verify
Both agents: tsc clean, tests green (80), build passes, parity. Agent A live:
429 after exceeding limit locally (set AI_RATE_LIMIT=2 env for the dev run,
call /api/ai-score 3× WITHOUT Anthropic key — wait, key check runs first; so
test the limiter unit-style instead + verify route wiring compiles; a unit
test for checkRateLimit with mocked kv is required). No dev server for B.
