import { z } from "zod";
import type { JobFlag, JobRole, Region, Salary, Seniority } from "./types.ts";

// Shared by the feed API route (parsing) and the Feed tab (building URLs).

export const FEED_PAGE = 50;
export const FEED_ROLES = ["frontend", "fullstack", "backend", "mobile", "general"] as const satisfies readonly JobRole[];
export const FEED_SENIORITY = ["junior", "mid", "senior", "lead"] as const satisfies readonly Seniority[];

/** "posted": the employer's publish date; "found": when the scanner first saw the job. */
export const FEED_SORTS = ["posted", "found"] as const;
export type FeedSort = (typeof FEED_SORTS)[number];

/** Filters shared by the Feed and the Inbox. */
export interface ListFilter { q: string; roles: JobRole[]; seniority: Seniority[]; openToUa: boolean; salary: boolean; stack: string[] }
export interface FeedFilter extends ListFilter { sort: FeedSort }
export const DEFAULT_FEED_FILTER: FeedFilter = { q: "", roles: [], seniority: [], openToUa: true, salary: false, stack: [], sort: "posted" };

/** postedAt is the key of the "posted" sort (the found date when the publish date is unknown). */
export interface FeedCursor { firstSeen: string; id: string; postedAt?: string }
export interface FeedJob {
  id: string; sourceId: string; company: string; title: string; url: string; applyUrl: string;
  locations: string[]; published: string | null; firstSeen: string;
  /** Parsed publish date; null when the source gives none. */
  postedAt: string | null;
  role: JobRole; seniority: Seniority | null; regions: Region[]; openToUa: boolean | null;
  salary: Salary | null; stack: string[]; flags: JobFlag[];
}
export interface FeedPage { jobs: FeedJob[]; nextCursor: string | null; total: number }

const instant = z.iso.datetime({ offset: true });
const cursorSchema = z.object({ firstSeen: instant, id: z.string().min(1).max(200), postedAt: instant.optional() });

export function encodeCursor(cursor: FeedCursor): string {
  return Buffer.from(JSON.stringify(cursor)).toString("base64url");
}

export function decodeCursor(value: string): FeedCursor {
  let parsed: unknown;
  try {
    parsed = JSON.parse(Buffer.from(value, "base64url").toString("utf8"));
  } catch {
    throw new Error("Невалідний курсор");
  }
  return cursorSchema.parse(parsed);
}

export const feedQuerySchema = z.object({
  q: z.string().trim().max(200).default(""),
  role: z.array(z.enum(FEED_ROLES)).max(FEED_ROLES.length).default([]),
  seniority: z.array(z.enum(FEED_SENIORITY)).max(FEED_SENIORITY.length).default([]),
  openToUa: z.enum(["0", "1"]).optional(),
  salary: z.enum(["0", "1"]).optional(),
  stack: z.array(z.string().trim().min(1).max(40)).max(20).default([]),
  cursor: z.string().max(400).optional(),
});

/** Raw query values in the shape feedQuerySchema parses. */
export function feedQueryInput(params: URLSearchParams) {
  return {
    q: params.get("q") ?? undefined,
    role: params.getAll("role"),
    seniority: params.getAll("seniority"),
    openToUa: params.get("openToUa") ?? undefined,
    salary: params.get("salary") ?? undefined,
    stack: params.getAll("stack"),
    cursor: params.get("cursor") ?? undefined,
  };
}

export function toListFilter(q: z.infer<typeof feedQuerySchema>): ListFilter {
  return { q: q.q, roles: q.role, seniority: q.seniority, openToUa: q.openToUa === "1", salary: q.salary === "1", stack: q.stack };
}

export function parseFeedQuery(params: URLSearchParams): { filter: FeedFilter; cursor: FeedCursor | null } {
  const q = feedQuerySchema.extend({ sort: z.enum(FEED_SORTS).default("posted") }).parse({ ...feedQueryInput(params), sort: params.get("sort") ?? undefined });
  return { filter: { ...toListFilter(q), sort: q.sort }, cursor: q.cursor ? decodeCursor(q.cursor) : null };
}

export function feedSearchParams(filter: FeedFilter, cursor: string | null): URLSearchParams {
  const params = listSearchParams(filter, cursor);
  params.set("sort", filter.sort);
  return params;
}

export function listSearchParams(filter: ListFilter, cursor: string | null): URLSearchParams {
  const params = new URLSearchParams();
  if (filter.q.trim()) params.set("q", filter.q.trim());
  for (const role of filter.roles) params.append("role", role);
  for (const level of filter.seniority) params.append("seniority", level);
  if (filter.openToUa) params.set("openToUa", "1");
  if (filter.salary) params.set("salary", "1");
  for (const tech of filter.stack) params.append("stack", tech);
  if (cursor) params.set("cursor", cursor);
  return params;
}
