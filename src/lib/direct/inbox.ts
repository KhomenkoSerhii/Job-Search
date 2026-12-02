import { z } from "zod";
import {
  decodeCursor,
  feedQueryInput,
  feedQuerySchema,
  DEFAULT_FEED_FILTER,
  feedSearchParams,
  toFeedFilter,
  type FeedCursor,
  type FeedFilter,
  type FeedJob,
} from "./feed.ts";
import type { DirectJob, DirectMatch, JobRole } from "./types.ts";

// Shared by the Inbox API route (parsing) and the Inbox view (building URLs).

export const INBOX_PAGE = 50;
export const INBOX_SEGMENTS = ["matches", "engineering", "startups"] as const;
export type InboxSegment = (typeof INBOX_SEGMENTS)[number];

/** Which rows to list by their viewed mark. */
export const INBOX_SHOW = ["new", "all", "viewed"] as const;
export type InboxShow = (typeof INBOX_SHOW)[number];

export interface InboxFilter extends FeedFilter {
  segment: InboxSegment;
  show: InboxShow;
  /** Adds review rows to the matches and startups segments. */
  includeReview: boolean;
  /** Adds non-React engineering rows to the startups segment. */
  includeOther: boolean;
  remoteOnly: boolean;
  /** Hides jobs with red flags. */
  hideFlagged: boolean;
  /** Only AI-native roles. */
  aiNative: boolean;
}
export const DEFAULT_INBOX_FILTER: InboxFilter = {
  ...DEFAULT_FEED_FILTER, segment: "matches", show: "new", includeReview: false, includeOther: false, remoteOnly: false, hideFlagged: false, aiNative: false,
};

export interface InboxJob extends Omit<FeedJob, "role"> {
  role: JobRole | null;
  remote: DirectJob["remote"];
  viewed: boolean;
  matchKind: DirectMatch["kind"];
  /** Match score out of 100; null for rows that are not a match or review. */
  score: number | null;
}
export type InboxCounts = Record<InboxSegment, number>;
export interface InboxPage { jobs: InboxJob[]; nextCursor: string | null; counts: InboxCounts }

const FLAGS = ["includeReview", "includeOther", "remoteOnly", "hideFlagged", "aiNative"] as const;

const flag = z.enum(["0", "1"]).optional();
const querySchema = feedQuerySchema.extend({
  segment: z.enum(INBOX_SEGMENTS).default("matches"),
  show: z.enum(INBOX_SHOW).default("new"),
  includeReview: flag,
  includeOther: flag,
  remoteOnly: flag,
  hideFlagged: flag,
  aiNative: flag,
});

export function parseInboxQuery(params: URLSearchParams): { filter: InboxFilter; cursor: FeedCursor | null } {
  const q = querySchema.parse({
    ...feedQueryInput(params),
    segment: params.get("segment") ?? undefined,
    show: params.get("show") ?? undefined,
    ...Object.fromEntries(FLAGS.map((key) => [key, params.get(key) ?? undefined])),
  });
  return {
    filter: {
      ...toFeedFilter(q),
      segment: q.segment,
      show: q.show,
      includeReview: q.includeReview === "1",
      includeOther: q.includeOther === "1",
      remoteOnly: q.remoteOnly === "1",
      hideFlagged: q.hideFlagged === "1",
      aiNative: q.aiNative === "1",
    },
    cursor: q.cursor ? decodeCursor(q.cursor) : null,
  };
}

export function inboxSearchParams(filter: InboxFilter, cursor: string | null): URLSearchParams {
  const params = feedSearchParams(filter, cursor);
  params.set("segment", filter.segment);
  params.set("show", filter.show);
  for (const key of FLAGS) if (filter[key]) params.set(key, "1");
  return params;
}
