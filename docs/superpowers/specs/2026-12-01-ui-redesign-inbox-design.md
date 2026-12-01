# UI redesign: four sections and a unified Inbox

## Problem
The app has nine tabs (Google search, Jobs, Прямі вакансії, Стартапи, Стрічка,
Заявки, Board, Resources, Threads). Three of them show the same thing from
different sources (Direct, Startups, Feed), three are manual search tools, and
technical monitor state (source counters, error types, parser notes, full-scan
progress) sits above the vacancies in «Прямі вакансії». Navigation mixes English
and Ukrainian, the subtitle under the title is outdated, and the blocks carry so
much explanatory text that few vacancies fit on screen.

Goal: fewer places to look, vacancies first, everything technical in one place.

## Decisions (agreed in brainstorming)
- **Four sections** instead of nine tabs: Вхідні, Борд, Пошук, Монітор.
- **Inbox layout:** a dense list with a detail panel (mail-client style).
- **Shell:** section menu on top, filters as one row of chips under it.
- **Visual style:** keep the current look (gradient background, glass panels,
  indigo accent); make blocks denser and drop explanatory text.
- Light and dark themes stay. All navigation in Ukrainian.

## Sections

| Section | Contents | Replaces |
|---|---|---|
| **Вхідні** | One vacancy list + detail panel; segments «React-збіги», «Усі інженерні», «Стартапи»; filter chips | Прямі вакансії, Стартапи, Стрічка |
| **Борд** | Sub-tabs «Канбан» (the current Board) and «Заявки» (auto-apply list and statuses) | Board, Заявки (list part) |
| **Пошук** | Sub-tabs «Google», «Job-борди» (current Jobs tab), «Threads» | Google search, Jobs, Threads |
| **Монітор** | Short scan status, source errors, full scan, startups refresh, sources table, profile/CV/auto-apply, notifications, pause | technical part of Прямі вакансії and Заявки |

- Resources moves into the «?» menu in the header.
- Old URLs keep working: `?tab=google|jobs|threads` → Пошук with that sub-tab,
  `?tab=board` → Борд, `?tab=apply` → Борд › Заявки, `?tab=direct|startups|feed`
  → Вхідні with the matching segment, `?tab=resources` opens the «?» menu page.
- The product tour (`src/lib/tour/steps.ts`) points at the four new sections.
- Behaviour, data and statuses do not change in the move; only placement does.

## Inbox

### Data: RPC `direct_inbox(p_filter jsonb, p_cursor jsonb, p_limit int)`
Server-side, keyset-paginated like `direct_feed` (newest first,
`first_seen desc, id desc`, 50 per page, no description in the list), plus
per-segment counts so the chips can show numbers.

Segments (`p_filter->>'segment'`):
- `matches`: `match_kind = 'match'` in any lane (main and startups), any work
  arrangement; with `includeReview: true` also `match_kind = 'review'`.
- `engineering`: `role is not null and remote = 'remote'` (today's Feed).
- `startups`: rows whose source is in the startups lane (`grp = 'startups'`)
  and that are a match/review or have a role.

Common filters: `q`, `openToUa`, `roles`, `seniority`, `stack`, `salary`,
`remoteOnly`, `viewed` (default: unviewed only). Closed rows are never listed.
`security definer`, `search_path` pinned, execute only for `service_role`.

The Direct snapshot stays for the Monitor (sources, lanes, progress,
applications); the Inbox no longer depends on it for the job list.

### API
`GET /api/direct/inbox` — owner cookie (401 otherwise), Zod-validated query
(400 on bad input), returns `{ jobs, nextCursor, counts: { matches, engineering,
startups } }`. Existing endpoints stay: `action=job` for the description,
`POST {action:'viewed'}` for hide/unhide, `POST {action:'prepare'}` for
auto-apply, `POST /api/cover-letter` for letters.

### List
- One row per vacancy: «нова» badge (unviewed and first seen since the last
  visit), title, company, location or region, age, salary when known.
- The selected row is highlighted; the panel shows it.
- «+ переглянуті» chip includes viewed rows; «+ на перевірку» chip adds review
  rows to the matches segment.
- Infinite scroll with a «Показати ще» fallback; after a next-page error no
  automatic retry (same rule as the Feed).

### Detail panel
- Header: title, company, location, badges (region / open to UA-EU, seniority,
  salary, stack).
- «Чому збіг»: `match.reason` and evidence quotes, for matches and review rows.
- Red flags (`flags`): gambling, adult, location restriction, unpaid.
- Description, loaded on selection through `action=job` and cached.
- Actions: «Відкрити ↗»; «★ У Борд» (yellow «У Борді» when present, a second
  click removes it, with a confirm when it has moved past «Обрані» or has a
  note); «Лист» (calls `/api/cover-letter` with title, company, description and
  url, shows the letter with «Копіювати»; errors such as a missing profile or
  the daily limit are shown in place); «Сховати» / «Повернути» (`viewed`);
  «Підготувати заявку» for matches (the existing `prepare` action).
- Hiding removes the row from the default view and shows a short
  «Повернути» snackbar.

### Interaction
- Keyboard: ↑/↓ or j/k move the selection, Enter opens the vacancy, `s` toggles
  the Board, `h` hides; ignored while typing in an input.
- Phone width: the panel opens over the list with a «Назад» button.
- New scans: the existing version poll invalidates the Inbox queries, so new
  rows appear without a reload.

## Monitor
- Top: one line — sources checked in the last 24 h, last scan time, errors
  count, and the pause/resume and «Перевірити зараз» buttons.
- Collapsible blocks: source errors by type, full scan (existing
  `FullScanPanel`), startups refresh, sources table (moved from Заявки),
  profile/CV/auto-apply (moved from Заявки), notifications.

## Phases
1. **Shell** — new header and four sections, existing tabs moved under
   Борд/Пошук/Монітор, URL redirects, tour steps, Ukrainian navigation, Resources
   in the «?» menu. Temporarily Вхідні shows today's Прямі вакансії and Стрічка
   as sub-tabs. The app is fully usable after this phase.
2. **Inbox** — `direct_inbox` migration, API, list + detail panel, hide/undo,
   letter, keyboard, phone layout; then the old Direct/Startups/Feed views are
   removed from Вхідні (their monitor parts already live in Монітор).

Each phase is its own plan and PR.

## Testing
- SQL (`npm run test:sql`): `direct_inbox` segments, filters, viewed default,
  cursor, counts.
- API: Zod validation, 401, cursor and counts passthrough.
- Components: section navigation and URL redirects; Inbox list selection,
  hide + undo, keyboard shortcuts (not while typing), Board toggle, letter
  states.
- E2E: the new section list, old `?tab=` URLs, logged-out Inbox and Monitor
  show the login, axe scan of every section in both themes.
- One full verification pass at the end of each phase.
