# Phase 5 — Kanban board (replaces the Stats tab)

Replace the «📊 Статистика / Stats» tab with a Teal/Huntr-style drag-and-drop
pipeline board. Cards = tracked jobs (anything with a status); dragging a card
between columns changes its status. Persists through the existing statusMap
(localStorage + KV sync) — no new storage.

**Drag-and-drop library:** use **@dnd-kit** (`npm i @dnd-kit/core`) — better UX,
touch and keyboard support, React 19 compatible. This is an approved new
dependency for this phase. Use `DndContext` + `useDraggable` (cards) +
`useDroppable` (columns); on `onDragEnd`, if `over` is a column whose status
differs from the card's, update the status. (Sortable within a column is not
required — order by `ts` desc.) If the install fails for any reason, fall back
to native HTML5 DnD and note it.

`src/lib/types.ts` already updated: `JobStatusEntry` gained optional
`title?`, `company?`, `url?` (display snapshot so a card keeps its label even
after the job leaves the fetch cache). Do NOT edit types.

## Columns → status mapping

| Column (uk / en)        | JobStatus  |
|-------------------------|------------|
| Обране / Wishlist       | `star`     |
| Відгук / Applied        | `applied`  |
| Скринінг / Screening    | `screening`|
| Інтерв'ю / Interview    | `interview`|
| Офер / Offer            | `offer`    |
| Відмова / Rejected      | `rejected` |

`hidden` is NOT a column (it's the hide action) — hidden jobs never appear on
the board. Column header shows the count.

## Files

- **`src/components/BoardTab.tsx`** (new): reads `statusMap` from localStorage
  key `jobSearchBuilder.status.v1` via `useLocalStorage` (same reactive hook
  StatsTab used, so it live-updates when statuses change on the Jobs tab and
  vice-versa). Groups entries by status into the 6 columns. Card shows
  `entry.title || entry.url || url-key`, company subline (`entry.company`),
  relative date of `entry.ts`, and a 📝 dot if `note`. Card is a link to
  `entry.url ?? <the map key>` (target _blank) — but dragging must not trigger
  navigation (guard: only open on click when not dragged).
  - **Drag** (via @dnd-kit): cards `useDraggable` (id = url-key), columns
    `useDroppable` (id = status). On `onDragEnd`: if dropped over a column with
    a different status → update that job's entry to the column's status with
    `ts: Date.now()`, preserving note/followupAt/title/company. Highlight the
    hovered column. Writing back: BoardTab owns its own
    `useLocalStorage<StatusMap>(KEY_STATUS, {})` instance; the shared same-tab
    pub/sub in useLocalStorage keeps JobsTab in sync. A plain click on a card
    (no drag) opens its url — @dnd-kit distinguishes click vs drag via an
    activation constraint (e.g. distance 5px).
  - Empty state per column (muted «—» / hint). Whole-board empty state: hint to
    star jobs on the «⚡ Вакансії» tab.
  - Horizontal scroll wrapper; columns min-width ~240px; card styling matches
    existing cards (border, radius, --card/--bg vars).
- **`src/components/JobsTable.tsx`**: at the status-change and note-save call
  sites, pass the job so the snapshot is captured. Change `onStatusChange`
  signature to also receive the job (or title/company/url) and
  `onNoteSave` likewise — whichever is least invasive. The captured
  `title`/`company`/`url` must be written into the JobStatusEntry.
- **`src/components/JobsTab.tsx`**: update `setStatus`/`setNote` to accept and
  persist `title`/`company`/`url` into the entry (merge, don't drop existing
  note/followup). Telegram-webhook-set statuses won't have a title — that's
  fine, card falls back to url.
- **`src/app/page.tsx`**: replace the `stats` tab with `board`
  (id `"board"`, label `t("tabs.board")`, content `<BoardTab />`). Remove the
  StatsTab import. **Delete `src/components/StatsTab.tsx`.**
- **i18n** (`uk.ts` + `en.ts`, keep in sync): `tabs.board`, the 6 column
  labels (`board.col.star` … `board.col.rejected`), `board.empty`,
  `board.emptyColumn`. Remove now-unused `tabs.stats` and stats-only keys if
  any (leave if referenced elsewhere).

## Verify
`npx tsc --noEmit` clean, `npm test` green (StatsTab has no tests; if a test
references it, update), `npm run build` passes. Do not run the dev server.
Report files + any deviations.
