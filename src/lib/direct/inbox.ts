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

export interface InboxFilter extends FeedFilter {
  segment: InboxSegment;
  /** Adds review rows to the matches segment. */
  includeReview: boolean;
  remoteOnly: boolean;
  /** Includes rows already marked as viewed. */
  viewed: boolean;
  /** Hides jobs with red flags. */
  hideFlagged: boolean;
}
export const DEFAULT_INBOX_FILTER: InboxFilter = {
  ...DEFAULT_FEED_FILTER, segment: "matches", includeReview: false, remoteOnly: false, viewed: false, hideFlagged: false,
};

export interface InboxJob extends Omit<FeedJob, "role"> {
  role: JobRole | null;
  remote: DirectJob["remote"];
  viewed: boolean;
  matchKind: DirectMatch["kind"];
}
export type InboxCounts = Record<InboxSegment, number>;
export interface InboxPage { jobs: InboxJob[]; nextCursor: string | null; counts: InboxCounts }

const FLAGS = ["includeReview", "remoteOnly", "viewed", "hideFlagged"] as const;

const flag = z.enum(["0", "1"]).optional();
const querySchema = feedQuerySchema.extend({
  segment: z.enum(INBOX_SEGMENTS).default("matches"),
  includeReview: flag,
  remoteOnly: flag,
  viewed: flag,
  hideFlagged: flag,
});

export function parseInboxQuery(params: URLSearchParams): { filter: InboxFilter; cursor: FeedCursor | null } {
  const q = querySchema.parse({
    ...feedQueryInput(params),
    segment: params.get("segment") ?? undefined,
    ...Object.fromEntries(FLAGS.map((key) => [key, params.get(key) ?? undefined])),
  });
  return {
    filter: {
      ...toFeedFilter(q),
      segment: q.segment,
      includeReview: q.includeReview === "1",
      remoteOnly: q.remoteOnly === "1",
      viewed: q.viewed === "1",
      hideFlagged: q.hideFlagged === "1",
    },
    cursor: q.cursor ? decodeCursor(q.cursor) : null,
  };
}

export function inboxSearchParams(filter: InboxFilter, cursor: string | null): URLSearchParams {
  const params = feedSearchParams(filter, cursor);
  params.set("segment", filter.segment);
  for (const key of FLAGS) if (filter[key]) params.set(key, "1");
  return params;
}
