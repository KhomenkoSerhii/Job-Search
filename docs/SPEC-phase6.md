# Phase 6 — manual job add/edit on the board + wider modals

Two features, both UI-only (client). `src/lib/types.ts` already updated:
`JobStatusEntry` gained `description?: string` and `manual?: boolean`. Do NOT
edit types.

## 6A. Manual create + edit of jobs (Kanban board)

Model: a tracked job lives in `statusMap` (localStorage key
`jobSearchBuilder.status.v1`, synced to KV) keyed by url. Real jobs use the
ATS url; **manual jobs use a synthetic key `manual:<crypto.randomUUID()>`**
with `manual: true`. All display data is in the entry itself
(`title`/`company`/`description`/`url`/`status`/`ts`/`note`/`followupAt`).

New component **`src/components/JobModal.tsx`** — one modal, two modes:
- **Create**: fields Company (required), Job Title (required), Job Description
  (plain `<textarea>`, optional, ≤5000 chars), Column/Status
  (`<select>` over the 6 board statuses — default = the column the user clicked
  «+» in, else `star`). Save → new `manual:<uuid>` entry
  `{ status, ts: Date.now(), title, company, description, manual: true }`.
- **Edit** (existing entry): same fields prefilled + Status select + optional
  Note textarea + follow-up `<input type="date">`. Save merges into the entry
  (preserve fields not shown). **Delete** button (removes the key from
  statusMap) with a confirm. If the entry has a real `url` (not manual), show
  an «Відкрити вакансію ↗ / Open posting ↗» link and make the company/title
  editable-but-note-they're-a-local-snapshot (no special handling needed —
  just save into the entry).
- Writing: JobModal receives `statusMap` + an `onChange(nextMap)` from
  BoardTab (which owns the `useLocalStorage<StatusMap>` instance) — do NOT open
  a second useLocalStorage in the modal. Esc/overlay-click closes.

**BoardTab wiring:**
- «+ Додати вакансію / + Add job» button in each column header (creates in that
  column) and/or one top-level button. Clicking a **card** opens JobModal in
  edit mode for that entry (this replaces the current "click opens url"
  behavior — the url is now reachable via the modal's open-link). Keep the
  drag-vs-click activation guard so dragging doesn't open the modal.
- Manual cards may show a small «✎ / manual» hint; not required.

## 6B. Wider modals, no vertical scroll

- **SettingsModal**: currently `max-w-[560px]` + `max-h-[85vh] overflow-y-auto`
  (scrolls a lot). Widen to `max-w-[860px]` and lay the sections in a
  responsive 2-column grid (`grid md:grid-cols-2 gap-5`) so on a normal screen
  everything fits without vertical scroll. Keep `max-h-[90vh] overflow-y-auto`
  as a safety net for very short viewports, but the goal is no scroll at
  ~900px tall. Language + Theme can share the top row; Telegram + Profile the
  next; Help spans full width at the bottom. Keep all existing functionality
  (test button, webhook status, how-to accordion) intact.
- **JobModal**: comfortable width `max-w-[640px]`, content should fit without
  scroll for typical input (textarea ~6 rows). Same overlay pattern as
  SettingsModal.

## i18n
Add keys to BOTH `uk.ts` and `en.ts` (parity is verified): `board.addJob`,
`job.company`, `job.title`, `job.description`, `job.column`, `job.note`,
`job.followup`, `job.save`, `job.delete`, `job.deleteConfirm`, `job.open`,
`job.createTitle`, `job.editTitle`, `job.required`, `job.discard`.

## Verify
`npx tsc --noEmit` clean, `npm test` green, `npm run build` passes, i18n key
parity (uk == en). Do not run the dev server. Report files + deviations.
