# Threads Search - Design

Add a keyword search over Threads (Meta) posts as a standalone tab, separate
from the existing job pipeline.

## Motivation

The app currently pulls structured vacancies from 13 sources (7 ATS
platforms + 6 job boards), all via documented public APIs. Threads has no
comparable API: the official Threads API's keyword-search endpoint requires
App Review and an OAuth token tied to a Threads account owner, and only
covers recent public posts. The user wants Threads coverage anyway, on the
unofficial path - hitting Threads's own internal web-client API the way
`threads.net/search` does, the way various reverse-engineered `threads-api`
projects do.

## Decisions taken up front

- **Unofficial API access, accepted risk.** No App Review, no OAuth. This
  means: no documented contract, no stability guarantee, and it can break
  without notice on any Threads client update. First implementation is
  best-effort against publicly-known reverse-engineered request shapes and
  will very likely need adjustment once tested against the live site -
  this is not a solved problem going in.
- **Fully isolated from the job pipeline.** No changes to `Job`,
  `AtsSource`, `BoardSource`, dedup, AI scoring, cron digest, or Telegram.
  Threads posts aren't vacancies with company/location/salary fields, and
  an unstable source has no business sitting next to APIs that currently
  never break.
- **View/search only.** Results are not addable to the Kanban board and
  are not part of the cron digest. Just a search box and a result list.
- **New standalone tab** ("🧵 Threads"), not folded into the "⚡ Jobs" tab's
  board list.

## Data model

`src/lib/types.ts` gains a type deliberately separate from `Job`:

```ts
export interface ThreadsPost {
  id: string;             // stable: `threads:${permalink}`
  text: string;            // post text, plain, truncated to 2000 chars
  authorHandle: string;    // "@handle", without the leading "@" stripped elsewhere
  permalink: string;       // https://www.threads.net/@handle/post/xxxx
  publishedAt: string | null; // ISO 8601
}
```

No `company`/`locations`/`remote`/`salary` - those fields don't exist on a
social post and forcing them onto `Job` would be actively misleading.

## New files

**`src/lib/threadsSearch.ts`** - pure fetch + parse logic, no React:

- `export async function searchThreads(query: string): Promise<ThreadsPost[]>`
- Fetches Threads's internal search endpoint (the same one the
  `threads.net/search?q=` web page uses), with the User-Agent / headers
  needed to get a JSON-ish response rather than the SPA shell.
- Parses whatever the endpoint returns into `ThreadsPost[]`; strips HTML,
  truncates text, builds `id`/`permalink`.
- Same conventions as `src/lib/fetchers/*`: `AbortSignal.timeout(15000)`,
  throws on non-2xx / malformed shape so the route can turn that into a
  clean error rather than a crash.
- A code comment at the top flags this as unofficial/reverse-engineered and
  points at this spec, so a future reader isn't surprised by the fragility.

**`src/app/api/threads-search/route.ts`**:

- `POST { query: string }` → `{ posts: ThreadsPost[] }` on success, or
  `{ posts: [], error: string }` on failure (never a 5xx for "Threads
  changed their API" - that's an expected, handled state, not a bug).
- Rejects empty/whitespace-only `query` with 400.
- Rate-limited via the existing `checkRateLimit(request, "threads-search")`
  / `rateLimitMessage()` from `src/lib/ratelimit.ts` (same IP-based
  mechanism as `/api/ai-score` and `/api/cover-letter`) - Threads can and
  will rate-limit or block an IP that hammers its internal endpoint, so
  this ships from day one, not as a follow-up.
- `maxDuration` 15s (single request, no fan-out like `/api/jobs`).

**`src/components/ThreadsSearchTab.tsx`**:

- A text input + "Search" button, calling `POST /api/threads-search`.
- Result list: one card per post - text, `authorHandle`, relative/short
  date, "Open in Threads" link (`permalink`, `target="_blank"`).
- Loading state while the request is in flight; empty state ("no results")
  distinct from the error state (Threads unreachable / blocked).
- No dedup, no filters, no status/board wiring - a thin search UI.

**`src/components/Tabs.tsx` wiring**: new tab entry, id `"threads"`, label
`"🧵 Threads"`, alongside the existing Google search / Jobs / Board /
Resources tabs.

## Error handling

- Network failure, non-2xx, or unparseable response from Threads all
  collapse to the same `{ posts: [], error }` shape from the route.
  `ThreadsSearchTab` shows "Search in Threads is temporarily unavailable"
  rather than a blank list with no explanation.
- Rate limit exceeded → 429 with `rateLimitMessage()`, same UX pattern the
  AI routes already use.

## i18n

New keys in both `uk.ts` and `en.ts`: tab label, search placeholder, empty
state, error state, "Open in Threads" link text.

## Testing

Unit tests for `src/lib/threadsSearch.ts` (`src/lib/__tests__/threadsSearch.test.ts`):

- a mocked well-formed response parses into the expected `ThreadsPost[]`
- HTML in post text gets stripped; long text gets truncated
- a malformed/unexpected response shape throws (so the route's catch turns
  it into `{ posts: [], error }` instead of a 500)

No live/e2e test against real Threads - there is no stable contract to
assert against, and a scheduled test hitting Threads's internal API would
itself be a good way to get an IP flagged.

Browser verification: search returns results, empty query is rejected,
empty results state, forced-error state (temporarily point the fetch at a
bad URL) renders the unavailable message, both themes.

## Deliberately out of scope

- Adding a found post to the Kanban board.
- Cron digest / Telegram inclusion.
- Pagination / infinite scroll - a single page of results is enough for a
  best-effort unofficial source.
- Retrying or working around a future Threads block - if the endpoint
  breaks, the error state is the intended behavior until someone updates
  `threadsSearch.ts` for the new shape.
