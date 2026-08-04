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
