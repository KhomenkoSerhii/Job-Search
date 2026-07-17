# Phase 8 — personal digest filters, job viewer, cover letters, bookmarklet, catalog, export, analytics strip, PWA

`src/lib/types.ts` already updated: `AppSettings` gained `cronKeywords?` and
`cronRegions?`. Do NOT edit types.

Zones: **Agent A = server** (`src/lib/config.ts`, `src/app/api/*`, README),
**Agent B = client** (`src/components/*`, `src/app/page.tsx`,
`src/app/manifest.ts`, `src/lib/catalog.ts`, `src/lib/i18n/*`, `public/`).
Neither touches the other's zone. Both keep uk/en i18n parity.

---

## A1. Per-user digest filters

- `config.ts`: `getUserCronFilters(uid): Promise<{keywords: string, regions: string} | null>`
  — from KV config (`cronKeywords`/`cronRegions`, either may be set; fall back
  per-field to the global defaults used today: env `CRON_KEYWORDS` / default
  keywords, and the hardcoded regions string). Returns null only if KV off.
- `api/settings/route.ts` POST: accept `cronKeywords?`, `cronRegions?`
  (trim, ≤500 chars each, empty string deletes — same merge semantics as
  profile). GET: extend response with `digest: { keywords: string|null,
  regions: string|null }` (the user's saved values, not defaults; null if unset).
  NOTE: extend the response object inline (`{...status, digest}`) — do not
  edit types.ts.
- `api/cron/route.ts`: inside the per-user loop, build that user's
  `FilterState` from `getUserCronFilters(uid)` (days "2" + remoteOnly true stay
  fixed) and filter the globally fetched deduped `jobs` per user. The
  route-level `{ matched }` response keeps using the global/env filters as
  today. Owner (uid null) also honors his KV-saved digest filters when present.

## A2. `POST /api/cover-letter`

- Body: `{ title, company, description?, url?, lang? }` (lang "uk"|"en",
  default "en") + header `x-user-id`. 503 without `ANTHROPIC_API_KEY`.
  Profile: `body.profile` → `getProfile(uid)` → 400 «Заповни профіль кандидата
  в налаштуваннях (⚙️)». description truncated to 3000 chars.
- Model: `process.env.AI_SCORE_MODEL || "claude-opus-4-8"`, plain
  `client.messages.create`, `max_tokens: 2000`, NO json schema (free text).
  System prompt: write a concise, specific cover letter (~200–280 words) in
  {lang}, first person, grounded ONLY in the candidate profile and the job
  description; no invented achievements; skip addresses/dates; end with a
  short call to action. Return `{ letter: string }`. `maxDuration = 60`.
- README: short section for both A1 and A2.

---

## B1. Job viewer modal (`src/components/JobViewModal.tsx`)

Read-only details modal opened by clicking a row in JobsTable (row click =
anywhere not on a link/button/select/input — make the title cell text or a
new «👁» action button the trigger if full-row click is too fragile; prefer a
👁 button in the Дії column, simplest and unambiguous).

Contents: title (link out), company, source badge, locations, salary,
published date, AI score+verdict+companyNote if available, reviews link-outs
(reuse the same 3 links), full `job.description` (pre-wrap, scrollable area)
or a hint that description is only available after a fresh fetch (cached jobs
have it stripped), status select (same options, writes through the same
onStatusChange), and a **«📝 Cover letter» button** (B2). Width
`max-w-[760px]`, overlay+Esc close like other modals.

## B2. Cover letter UI

In JobViewModal: button «📝 Cover letter» + lang toggle (UA/EN pills,
default = current UI lang) → POST `/api/cover-letter` with
{title, company, description, url, lang, profile: localStorage
jobSearchBuilder.profile} + x-user-id header. Loading state; result shown in
a textarea (editable) with «Копіювати / Copy» button
(navigator.clipboard). Errors (503/400) shown inline.

## B3. Personal digest filters UI (SettingsModal)

In the Telegram section (below the token/chat form): two inputs «Ключові
слова дайджесту» and «Регіони дайджесту» prefilled from GET /api/settings
`digest` field, placeholder = the global defaults, save via POST
/api/settings {cronKeywords, cronRegions} (reuse existing save flow/status).
Hint: «порожньо = глобальні дефолти». Disabled without KV like the rest.

## B4. Analytics strip (BoardTab)

Above the columns: a compact stat strip — total tracked, applied this ISO
week, and conversion percentages applied→screening→interview→offer (from
current statuses, same math the old StatsTab used). Small muted text/pills,
one row, no separate tab.

## B5. Export / import (SettingsModal, Help section)

- «⬇️ Експорт даних»: downloads `job-search-backup.json` —
  `{ statuses: statusMap, profile, aiScores, exportedAt }` (read straight from
  localStorage keys jobSearchBuilder.status.v1 / .profile / .ai.v1). Use a
  Blob + a.download.
- «⬆️ Імпорт»: `<input type=file>` hidden; parse JSON, MERGE statuses by ts
  (newer wins, same rule as KV sync), overwrite profile only if non-empty,
  merge aiScores. Then saveJSON back so pub/sub updates the UI. Show a result
  message («імпортовано N записів»).

## B6. Bookmarklet

- `src/app/page.tsx`: on mount, read `location.search` for `bmUrl` + `bmTitle`;
  if present → upsert statusMap entry key = bmUrl with
  `{status:"star", ts: Date.now(), title: bmTitle, url: bmUrl}` (preserve
  existing entry fields if key exists), `history.replaceState` to strip the
  params, switch active tab to "board".
- SettingsModal Help section: a draggable bookmarklet link
  `javascript:location.href='<origin>/?bmUrl='+encodeURIComponent(location.href)+'&bmTitle='+encodeURIComponent(document.title)`
  (build with the real window.location.origin at render; label
  «➕ Зберегти вакансію»; hint: перетягни в панель закладок; на сторінці
  вакансії клікни — вона з'явиться на дошці в «Обране»).

## B7. Company catalog (`src/lib/catalog.ts` + JobsTab)

Curated packs `{ id, labelKey, lines: string[] }` of `platform:slug` lines.
Packs: «Remote-friendly (EU)», «AI companies», «Great startups». Populate with
~10–15 slugs per pack across ashby/greenhouse/lever/workable — **verify every
slug live with curl before including it** (e.g.
`curl -s https://api.ashbyhq.com/posting-api/job-board/<slug>` returns jobs;
greenhouse: `https://boards-api.greenhouse.io/v1/boards/<slug>/jobs`; lever:
`https://api.lever.co/v0/postings/<slug>?mode=json`; workable widget v1).
Drop slugs that 404/empty. In JobsTab under the companies textarea: a row of
small buttons «+ <pack label>» appending the pack's lines (skip duplicates)
to the textarea.

## B8. PWA manifest

`src/app/manifest.ts` (Next MetadataRoute.Manifest): name "Job Search",
short_name, start_url "/", display "standalone", background/theme colors
matching the palette, icon: add `public/icon.svg` (simple: rounded square,
accent background #4338ca, white 🔎 glyph or "JS" text) referenced as
`{src:"/icon.svg", sizes:"any", type:"image/svg+xml"}`.

---

## Verify (each agent)
`npx tsc --noEmit` clean, `npm test` green, `npm run build` passes, i18n
parity. Agent A additionally live-checks on PORT=3300 dev:
POST /api/cover-letter without key → 503; GET /api/settings → has `digest`
field; GET /api/cron still `{matched}`. Kill the server after
(`lsof -ti:3300 | xargs kill -9`). Agent B does NOT run the dev server.
