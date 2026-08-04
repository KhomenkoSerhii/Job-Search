# Threads Search Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add a "🧵 Threads" tab that searches Threads (Meta) posts by keyword, using an unofficial reverse-engineered path (no App Review / OAuth), fully isolated from the existing job pipeline.

**Architecture:** A pure parser (`parseThreadsSearchHtml`) extracts post-shaped JSON nodes embedded in the Threads search page's `data-sjs` script tags; a thin fetch wrapper (`searchThreads`) calls it. A `POST /api/threads-search` route wraps that in rate limiting and error handling, returning `{ posts, error? }` and never a 5xx for "Threads is unreachable." A new client tab (`ThreadsSearchTab`) provides the search box and result list.

**Tech Stack:** Next.js App Router route handler, TypeScript, vitest, existing `checkRateLimit` (`src/lib/ratelimit.ts`), existing i18n (`src/hooks/useI18n.tsx`, `src/lib/i18n/{en,uk}.ts`).

## Global Constraints

- Design doc: `docs/superpowers/specs/2026-08-04-threads-search-design.md` — read it before starting; every task below implements a piece of it.
- No changes to `Job`, `AtsSource`, `BoardSource`, dedup, AI scoring, cron digest, or Telegram.
- No addition to the Kanban board — view/search only.
- Server fetch: `AbortSignal.timeout(15000)`, matching `src/lib/fetchers/shared.ts` conventions (`FETCH_TIMEOUT_MS`).
- Rate limit bucket name: `"threads-search"`, via the existing `checkRateLimit(request, bucket)` / `rateLimitMessage()` — no changes needed to `src/lib/ratelimit.ts` itself, it's already generic over `bucket`.
- i18n: every user-facing string goes through `t("...")` with both `en.ts` and `uk.ts` populated (uk.ts is canonical/source per its header comment, but both must have the same key set for the build to be consistent with the rest of the file).
- Follow existing code style: no comments explaining *what*, only non-obvious *why* (see `src/lib/fetchers/shared.ts` and `src/lib/ratelimit.ts` for the house style).

---

### Task 1: `ThreadsPost` type

**Files:**
- Modify: `src/lib/types.ts`

**Interfaces:**
- Produces: `ThreadsPost { id: string; text: string; authorHandle: string; permalink: string; publishedAt: string | null }`, exported from `src/lib/types.ts`.

- [ ] **Step 1: Add the type**

Add after the existing `AiScore` interface (or any sensible spot near the other data-shape interfaces) in `src/lib/types.ts`:

```ts
export interface ThreadsPost {
  id: string;             // stable: `threads:${permalink}`
  text: string;            // post text, plain, truncated
  authorHandle: string;    // "@handle"
  permalink: string;       // https://www.threads.net/@handle/post/xxxx
  publishedAt: string | null; // ISO 8601
}
```

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`
Expected: no new errors.

- [ ] **Step 3: Commit**

```bash
git add src/lib/types.ts
git commit -m "feat: add ThreadsPost type"
```

---

### Task 2: `parseThreadsSearchHtml` (pure parser, TDD)

**Files:**
- Create: `src/lib/threadsSearch.ts`
- Test: `src/lib/__tests__/threadsSearch.test.ts`

**Interfaces:**
- Consumes: `ThreadsPost` from `src/lib/types.ts` (Task 1); `stripHtml`, `toIso` from `src/lib/fetchers/shared.ts`.
- Produces: `export function parseThreadsSearchHtml(html: string): ThreadsPost[]` — throws `Error` when the page has no recognizable `data-sjs` JSON blocks at all (format changed / blocked); returns `[]` when blocks are found but none look like a post (genuinely no results); returns parsed posts otherwise. Used by Task 3's `searchThreads` and directly by the tests in this task.

**Design notes for the implementer:**

Threads (like Instagram) server-renders its initial data as one or more
`<script type="application/json" data-sjs>...</script>` blocks containing
arbitrary nested JSON. There's no documented schema, so the parser scans
recursively for objects that *look like* a post: `{ code: string, user: {
username: string }, caption: { text: string } | null, taken_at?: number }`.
`code` is the post's shortcode, used to build the permalink
`https://www.threads.net/@{username}/post/{code}`.

Distinguishing "Threads changed their page format" (should surface as an
error) from "this query has zero results" (should surface as an empty
list) is only possible heuristically: if the page has *no* `data-sjs`
blocks whatsoever, something more fundamental than "no results" broke, so
that's the throw case. If blocks are present but none parse into a post
shape, that's treated as zero results.

- [ ] **Step 1: Write the failing tests**

Create `src/lib/__tests__/threadsSearch.test.ts`:

```ts
import { describe, expect, it } from "vitest";
import { parseThreadsSearchHtml } from "../threadsSearch";

function htmlWithBlobs(...blobs: unknown[]): string {
  const scripts = blobs
    .map((b) => `<script type="application/json" data-sjs>${JSON.stringify(b)}</script>`)
    .join("\n");
  return `<html><body>${scripts}</body></html>`;
}

describe("parseThreadsSearchHtml", () => {
  it("parses a well-formed post node into a ThreadsPost", () => {
    const html = htmlWithBlobs({
      require: [
        [
          "SomeModule",
          "wrap",
          [
            {
              data: {
                edges: [
                  {
                    node: {
                      thread_items: [
                        {
                          post: {
                            code: "Cxyz123",
                            user: { username: "acme_hr" },
                            caption: { text: "We're hiring a <b>frontend</b> engineer!" },
                            taken_at: 1712000000,
                          },
                        },
                      ],
                    },
                  },
                ],
              },
            },
          ],
        ],
      ],
    });

    const posts = parseThreadsSearchHtml(html);

    expect(posts).toHaveLength(1);
    expect(posts[0]).toEqual({
      id: "threads:https://www.threads.net/@acme_hr/post/Cxyz123",
      text: "We're hiring a frontend engineer!",
      authorHandle: "@acme_hr",
      permalink: "https://www.threads.net/@acme_hr/post/Cxyz123",
      publishedAt: new Date(1712000000 * 1000).toISOString(),
    });
  });

  it("truncates long post text", () => {
    const longText = "a".repeat(3000);
    const html = htmlWithBlobs({
      post: {
        code: "Clong",
        user: { username: "verbose_co" },
        caption: { text: longText },
        taken_at: 1712000000,
      },
    });

    const posts = parseThreadsSearchHtml(html);

    expect(posts).toHaveLength(1);
    expect(posts[0].text.length).toBe(2000);
  });

  it("handles a null caption and missing taken_at", () => {
    const html = htmlWithBlobs({
      post: {
        code: "Cnocaption",
        user: { username: "quiet_co" },
        caption: null,
      },
    });

    const posts = parseThreadsSearchHtml(html);

    expect(posts).toHaveLength(1);
    expect(posts[0].text).toBe("");
    expect(posts[0].publishedAt).toBeNull();
  });

  it("dedupes posts with the same permalink across multiple blobs", () => {
    const post = {
      code: "Cdup",
      user: { username: "same_co" },
      caption: { text: "hiring!" },
      taken_at: 1712000000,
    };
    const html = htmlWithBlobs({ a: { post } }, { b: { post } });

    const posts = parseThreadsSearchHtml(html);

    expect(posts).toHaveLength(1);
  });

  it("returns an empty array when data-sjs blocks exist but contain no post-shaped nodes", () => {
    const html = htmlWithBlobs({ unrelated: { data: [1, 2, 3] } });

    expect(parseThreadsSearchHtml(html)).toEqual([]);
  });

  it("throws when the page has no data-sjs blocks at all", () => {
    const html = "<html><body><div id='root'>JS-only shell</div></body></html>";

    expect(() => parseThreadsSearchHtml(html)).toThrow();
  });

  it("skips a script block that isn't valid JSON without throwing", () => {
    const html =
      `<script type="application/json" data-sjs>{not valid json</script>` +
      htmlWithBlobs({
        post: {
          code: "Cvalid",
          user: { username: "ok_co" },
          caption: { text: "still works" },
          taken_at: 1712000000,
        },
      });

    const posts = parseThreadsSearchHtml(html);

    expect(posts).toHaveLength(1);
    expect(posts[0].authorHandle).toBe("@ok_co");
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/lib/__tests__/threadsSearch.test.ts`
Expected: FAIL — `../threadsSearch` module doesn't exist yet.

- [ ] **Step 3: Implement `parseThreadsSearchHtml`**

Create `src/lib/threadsSearch.ts`:

```ts
// Threads has no public search API for arbitrary keywords (the official one
// requires Meta App Review + OAuth). This scans the JSON Threads embeds in
// `data-sjs` script blocks on its search page for objects shaped like a
// post — there is no documented schema, so this is inherently best-effort
// and will need updating if Threads changes its page internals. See
// docs/superpowers/specs/2026-08-04-threads-search-design.md.

import type { ThreadsPost } from "./types";
import { stripHtml, toIso } from "./fetchers/shared";

const SEARCH_URL = "https://www.threads.net/search";
const FETCH_TIMEOUT_MS = 15000;
const MAX_TEXT_LEN = 2000;
const MAX_RESULTS = 20;
const MAX_WALK_DEPTH = 14;

const SJS_BLOCK_RE = /<script[^>]*type="application\/json"[^>]*data-sjs[^>]*>([\s\S]*?)<\/script>/g;

interface PostNode {
  code: string;
  user: { username: string };
  caption: { text?: unknown } | null;
  taken_at?: unknown;
}

function isPostNode(node: unknown): node is PostNode {
  if (!node || typeof node !== "object") return false;
  const n = node as Record<string, unknown>;
  const user = n.user as Record<string, unknown> | undefined;
  return (
    typeof n.code === "string" &&
    !!user &&
    typeof user === "object" &&
    typeof user.username === "string"
  );
}

function toThreadsPost(node: PostNode): ThreadsPost {
  const permalink = `https://www.threads.net/@${node.user.username}/post/${node.code}`;
  const rawText =
    node.caption && typeof node.caption.text === "string" ? node.caption.text : "";
  const text = stripHtml(rawText).slice(0, MAX_TEXT_LEN);
  const publishedAt =
    typeof node.taken_at === "number" ? toIso(new Date(node.taken_at * 1000)) : null;
  return {
    id: `threads:${permalink}`,
    text,
    authorHandle: `@${node.user.username}`,
    permalink,
    publishedAt,
  };
}

function walk(node: unknown, out: Map<string, ThreadsPost>, depth: number): void {
  if (depth > MAX_WALK_DEPTH || out.size >= MAX_RESULTS) return;
  if (node === null || typeof node !== "object") return;
  if (isPostNode(node)) {
    const post = toThreadsPost(node);
    if (!out.has(post.id)) out.set(post.id, post);
  }
  const children = Array.isArray(node) ? node : Object.values(node as Record<string, unknown>);
  for (const child of children) {
    if (out.size >= MAX_RESULTS) return;
    walk(child, out, depth + 1);
  }
}

function extractJsonBlobs(html: string): unknown[] {
  const blobs: unknown[] = [];
  for (const match of html.matchAll(SJS_BLOCK_RE)) {
    try {
      blobs.push(JSON.parse(match[1]));
    } catch {
      // one malformed block doesn't invalidate the others
    }
  }
  return blobs;
}

export function parseThreadsSearchHtml(html: string): ThreadsPost[] {
  const blobs = extractJsonBlobs(html);
  if (blobs.length === 0) {
    throw new Error("Unexpected Threads response format (no data blocks found)");
  }
  const posts = new Map<string, ThreadsPost>();
  for (const blob of blobs) {
    walk(blob, posts, 0);
    if (posts.size >= MAX_RESULTS) break;
  }
  return Array.from(posts.values());
}

export async function searchThreads(query: string): Promise<ThreadsPost[]> {
  const url = `${SEARCH_URL}?q=${encodeURIComponent(query)}&serp_type=default`;
  const res = await fetch(url, {
    signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
      Accept: "text/html,application/xhtml+xml",
    },
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const html = await res.text();
  return parseThreadsSearchHtml(html);
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/lib/__tests__/threadsSearch.test.ts`
Expected: PASS, all 7 tests.

- [ ] **Step 5: Type-check**

Run: `npx tsc --noEmit`
Expected: no new errors.

- [ ] **Step 6: Commit**

```bash
git add src/lib/threadsSearch.ts src/lib/__tests__/threadsSearch.test.ts
git commit -m "feat: add Threads search HTML parser"
```

---

### Task 3: `POST /api/threads-search` route

**Files:**
- Create: `src/app/api/threads-search/route.ts`

**Interfaces:**
- Consumes: `searchThreads(query: string): Promise<ThreadsPost[]>` from `src/lib/threadsSearch.ts` (Task 2); `checkRateLimit(request, bucket): Promise<{ ok: boolean; remaining: number }>` and `rateLimitMessage(): string` from `src/lib/ratelimit.ts` (existing, unmodified).
- Produces: `POST /api/threads-search` — body `{ query: string }` → `200 { posts: ThreadsPost[] }` on success, `200 { posts: [], error: string }` when the Threads fetch/parse fails, `400 { error: string }` for empty query, `429 { error: string }` over the rate limit. Consumed by Task 5 (`ThreadsSearchTab`).

- [ ] **Step 1: Write the route**

Create `src/app/api/threads-search/route.ts`:

```ts
import { NextResponse } from "next/server";
import { searchThreads } from "@/lib/threadsSearch";
import { checkRateLimit, rateLimitMessage } from "@/lib/ratelimit";

export const maxDuration = 15;

interface ThreadsSearchBody {
  query?: string;
}

export async function POST(request: Request): Promise<Response> {
  const body = (await request.json().catch(() => ({}))) as ThreadsSearchBody;
  const query = (body.query ?? "").trim();
  if (!query) {
    return NextResponse.json({ error: "Порожній пошуковий запит" }, { status: 400 });
  }

  const rl = await checkRateLimit(request, "threads-search");
  if (!rl.ok) {
    return NextResponse.json({ error: rateLimitMessage() }, { status: 429 });
  }

  try {
    const posts = await searchThreads(query);
    return NextResponse.json({ posts });
  } catch (err) {
    return NextResponse.json({
      posts: [],
      error: (err as Error).message || "Пошук у Threads тимчасово недоступний",
    });
  }
}
```

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`
Expected: no new errors.

- [ ] **Step 3: Manual smoke test (dev server)**

Run: `npm run dev`, then in another terminal:

```bash
curl -s -X POST http://localhost:3000/api/threads-search \
  -H "Content-Type: application/json" -d '{"query":""}'
```

Expected: `400` with `{ "error": "Порожній пошуковий запит" }`.

```bash
curl -s -X POST http://localhost:3000/api/threads-search \
  -H "Content-Type: application/json" -d '{"query":"hiring frontend"}'
```

Expected: `200` with either `{ "posts": [...] }` or `{ "posts": [], "error": "..." }` — given the parser is best-effort against live Threads, either outcome is acceptable at this stage; what matters is it doesn't 500 and doesn't hang past 15s. If it errors, note the failure mode (useful for tuning `threadsSearch.ts` later, out of scope for this task).

- [ ] **Step 4: Commit**

```bash
git add src/app/api/threads-search/route.ts
git commit -m "feat: add /api/threads-search route"
```

---

### Task 4: i18n keys

**Files:**
- Modify: `src/lib/i18n/uk.ts`
- Modify: `src/lib/i18n/en.ts`

**Interfaces:**
- Produces: translation keys `tabs.threads`, `threads.placeholder`, `threads.search`, `threads.loading`, `threads.empty`, `threads.error`, `threads.open`. Consumed by Task 5 (`ThreadsSearchTab`) and Task 6 (`page.tsx` tab label).

- [ ] **Step 1: Add keys to `uk.ts`**

In `src/lib/i18n/uk.ts`, in the `// ---- tabs ----` block, add after `"tabs.resources": "Ресурси",`:

```ts
  "tabs.threads": "Threads",
```

Then add a new block near the end of the file (before the closing `};` — match the existing section-comment convention):

```ts
  // ---- Threads search ----
  "threads.placeholder": "Ключові слова, напр. \"шукаємо frontend розробника\"",
  "threads.search": "Шукати",
  "threads.loading": "Шукаємо в Threads…",
  "threads.empty": "Нічого не знайдено",
  "threads.error": "Пошук у Threads тимчасово недоступний",
  "threads.open": "Відкрити в Threads",
```

- [ ] **Step 2: Add the same keys to `en.ts`**

In `src/lib/i18n/en.ts`, in the `// ---- tabs ----` block, add after `"tabs.resources": "Resources",`:

```ts
  "tabs.threads": "Threads",
```

Then add, matching the same position as in `uk.ts`:

```ts
  // ---- Threads search ----
  "threads.placeholder": "Keywords, e.g. \"looking for a frontend engineer\"",
  "threads.search": "Search",
  "threads.loading": "Searching Threads…",
  "threads.empty": "No results found",
  "threads.error": "Search in Threads is temporarily unavailable",
  "threads.open": "Open in Threads",
```

- [ ] **Step 3: Type-check**

Run: `npx tsc --noEmit`
Expected: no new errors.

- [ ] **Step 4: Commit**

```bash
git add src/lib/i18n/uk.ts src/lib/i18n/en.ts
git commit -m "feat: add i18n keys for Threads search"
```

---

### Task 5: `ThreadsSearchTab` component

**Files:**
- Create: `src/components/ThreadsSearchTab.tsx`

**Interfaces:**
- Consumes: `ThreadsPost` from `@/lib/types` (Task 1); `POST /api/threads-search` (Task 3); `t()` from `useI18n()` (Task 4 keys); `Button` from `@/components/ui/button`, `Input` from `@/components/ui/input`.
- Produces: `export function ThreadsSearchTab(): JSX.Element`, default-exportable as a tab `content` in Task 6.

- [ ] **Step 1: Write the component**

Create `src/components/ThreadsSearchTab.tsx`:

```tsx
"use client";

import { useState } from "react";
import { Search, ExternalLink } from "lucide-react";
import { useI18n } from "@/hooks/useI18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { ThreadsPost } from "@/lib/types";

interface ThreadsSearchResponse {
  posts?: ThreadsPost[];
  error?: string;
}

export function ThreadsSearchTab() {
  const { t } = useI18n();
  const [query, setQuery] = useState("");
  const [posts, setPosts] = useState<ThreadsPost[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [searched, setSearched] = useState(false);

  const runSearch = async () => {
    const q = query.trim();
    if (!q) return;
    setLoading(true);
    setError("");
    try {
      const r = await fetch("/api/threads-search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: q }),
      });
      const data = (await r.json().catch(() => ({}))) as ThreadsSearchResponse;
      if (!r.ok) {
        setError(data.error || t("threads.error"));
        setPosts([]);
      } else if (data.error) {
        setError(data.error);
        setPosts([]);
      } else {
        setPosts(data.posts || []);
      }
    } catch (e) {
      setError((e as Error).message || t("threads.error"));
      setPosts([]);
    } finally {
      setLoading(false);
      setSearched(true);
    }
  };

  return (
    <div>
      <div className="mb-4 flex flex-wrap gap-2">
        <Input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") runSearch();
          }}
          placeholder={t("threads.placeholder")}
          className="max-w-[420px]"
        />
        <Button onClick={runSearch} disabled={loading || !query.trim()}>
          <Search size={14} className="inline shrink-0" />
          {loading ? t("threads.loading") : t("threads.search")}
        </Button>
      </div>

      {error ? (
        <div className="mb-3 text-xs text-(--bad, #e05555)">{error}</div>
      ) : null}

      {!loading && !error && searched && posts.length === 0 ? (
        <div className="rounded-[9px] border border-dashed border-(--border) bg-(--bg) px-3 py-2.5 text-[12.5px] text-(--muted)">
          {t("threads.empty")}
        </div>
      ) : null}

      <div className="flex flex-col gap-2.5">
        {posts.map((post) => (
          <div
            key={post.id}
            className="rounded-[14px] border border-(--border) bg-(--card) p-3.5"
          >
            <div className="mb-1 flex items-center justify-between gap-2">
              <span className="text-[13px] font-semibold text-(--accent)">
                {post.authorHandle}
              </span>
              {post.publishedAt ? (
                <span className="text-[11px] text-(--muted)">
                  {new Date(post.publishedAt).toLocaleDateString()}
                </span>
              ) : null}
            </div>
            <p className="mb-2 text-[13px] text-(--fg)">{post.text}</p>
            <a
              href={post.permalink}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-[12px] text-(--accent) no-underline hover:underline"
            >
              <ExternalLink size={12} className="inline shrink-0" />
              {t("threads.open")}
            </a>
          </div>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 2: Type-check**

Run: `npx tsc --noEmit`
Expected: no new errors. (`Button`/`Input` prop shapes must accept `onClick`/`disabled`/`value`/`onChange`/`onKeyDown`/`placeholder`/`className` — they already do, matching usage elsewhere e.g. `JobViewModal.tsx`.)

- [ ] **Step 3: Commit**

```bash
git add src/components/ThreadsSearchTab.tsx
git commit -m "feat: add ThreadsSearchTab component"
```

---

### Task 6: Wire the tab into the app shell

**Files:**
- Modify: `src/app/page.tsx`

**Interfaces:**
- Consumes: `ThreadsSearchTab` from `@/components/ThreadsSearchTab` (Task 5); `t("tabs.threads")` (Task 4).

- [ ] **Step 1: Add the import**

In `src/app/page.tsx`, add alongside the other tab component imports:

```ts
import { ThreadsSearchTab } from "@/components/ThreadsSearchTab";
```

- [ ] **Step 2: Add `"threads"` to `TAB_IDS`**

Change:

```ts
const TAB_IDS = ["google", "jobs", "board", "resources"] as const;
```

to:

```ts
const TAB_IDS = ["google", "jobs", "board", "resources", "threads"] as const;
```

- [ ] **Step 3: Add an icon import**

In the `lucide-react` import line, add `AtSign`:

```ts
import { Search, MessageSquare, Settings, Zap, SquareKanban, Globe, AtSign } from "lucide-react";
```

- [ ] **Step 4: Add the tab entry**

In the `tabs={[...]}` array in `page.tsx`, add a new entry after the `resources` entry:

```tsx
            {
              id: "threads",
              label: (
                <>
                  <AtSign size={14} className="inline shrink-0" /> {t("tabs.threads")}
                </>
              ),
              content: <ThreadsSearchTab />,
            },
```

- [ ] **Step 5: Type-check**

Run: `npx tsc --noEmit`
Expected: no new errors.

- [ ] **Step 6: Run the full test suite**

Run: `npm test`
Expected: all tests pass, including `src/lib/__tests__/threadsSearch.test.ts` from Task 2.

- [ ] **Step 7: Production build**

Run: `npm run build`
Expected: build succeeds with no type or lint errors.

- [ ] **Step 8: Browser verification**

Run: `npm run dev`, open `http://localhost:3000`:
- The "🧵 Threads" tab (labelled per `t("tabs.threads")`) appears after Resources and is clickable.
- Typing a query and pressing the Search button (or Enter) shows a loading state, then either results or the empty/error state.
- "Open in Threads" links open the post's `permalink` in a new tab.
- Switching language (UK/EN toggle) updates the tab label and search UI strings.
- Both light and dark themes render the result cards and error text legibly.
- Reload the page with `?tab=threads` in the URL — the Threads tab is active on load (exercises the existing `TAB_IDS` URL-sync logic from `page.tsx`).

- [ ] **Step 9: Commit**

```bash
git add src/app/page.tsx
git commit -m "feat: wire Threads search tab into the app shell"
```

---

## Post-implementation note

`threadsSearch.ts`'s parser is best-effort against Threads's actual page
structure, which was not verified live during planning (see the design
spec's stated risk). If the manual smoke test in Task 3 Step 3 or the
browser verification in Task 6 Step 8 shows `parseThreadsSearchHtml`
consistently throwing or returning empty against real queries that should
have results, that's expected follow-up work — inspect the real
`data-sjs` payload shape via browser devtools against `threads.net/search`
and adjust `isPostNode`/`toThreadsPost` in `src/lib/threadsSearch.ts`
accordingly. This is explicitly out of scope for "done" per the design
spec's accepted risk.
