// Made-up data for the guest (demo) mode. Nothing here comes from the database.
// Inbox filtering mirrors the SQL function direct_inbox (supabase/migrations/0013), so the
// demo behaves like the real list. The vacancies themselves arrive in the next stage.
import { encodeCursor, type FeedCursor } from "../direct/feed.ts";
import { INBOX_PAGE, INBOX_SEGMENTS, type InboxCounts, type InboxFilter, type InboxJob, type InboxPage, type InboxSegment } from "../direct/inbox.ts";
import type { DirectJob, DirectSnapshot } from "../direct/types.ts";

/** A demo vacancy: a full job plus the lane its source belongs to. */
export type DemoJob = DirectJob & { startup: boolean; postedAt: string | null };

const DEMO_JOBS: DemoJob[] = [];

export function demoSnapshot(now = new Date()): DirectSnapshot {
  return {
    settings: { monitoring: true, autoApply: false, intervalMinutes: 30, dailyLimit: 10 },
    candidate: { name: "", email: "", phone: "", linkedin: "", github: "", location: "", resumeName: "" },
    workerHeartbeat: null, workerMode: null, lastScan: now.toISOString(), startupsRefresh: null, totalCatalog: 0,
    sources: [], jobs: [], applications: [],
    lanes: { main: null, startups: null }, progress: { main: null, startups: null },
    ticks: [], revision: 1,
  };
}

export function demoJob(idOrUrl: string, jobs: DemoJob[] = DEMO_JOBS): DirectJob | null {
  return jobs.find((job) => job.id === idOrUrl || job.url === idOrUrl) ?? null;
}

const flagged = (job: DemoJob) => (job.flags ?? []).some((f) => f.kind === "location");

function inSegment(job: DemoJob, segment: InboxSegment, filter: InboxFilter): boolean {
  const wanted = job.match.kind === "match" || (filter.includeReview && job.match.kind === "review");
  if (segment === "matches") return wanted;
  if (segment === "engineering") return !!job.role && job.remote === "remote";
  return job.startup && (wanted || (filter.includeOther && job.match.kind === "skip" && !!job.role));
}

function passes(job: DemoJob, filter: InboxFilter): boolean {
  const q = filter.q.trim().toLowerCase();
  const stack = job.stack ?? [];
  return !job.closed
    && (filter.show === "all" || (filter.show === "viewed" ? !!job.viewed : !job.viewed))
    && (!filter.remoteOnly || job.remote === "remote")
    && (!filter.hideFlagged || !(job.flags ?? []).length)
    && (!filter.aiNative || stack.includes("AI-native"))
    && (!q || `${job.title} ${job.company} ${stack.join(" ")}`.toLowerCase().includes(q))
    && (!filter.roles.length || (!!job.role && filter.roles.includes(job.role)))
    && (!filter.seniority.length || (!!job.seniority && filter.seniority.includes(job.seniority)))
    && (!filter.openToUa || (job.openToUa !== false && !flagged(job)))
    && (!filter.salary || !!job.salary)
    && (!filter.stack.length || filter.stack.some((t) => stack.includes(t)));
}

const sortAt = (job: DemoJob, filter: InboxFilter) => (filter.sort === "posted" ? job.postedAt ?? job.firstSeen : job.firstSeen);

function toInboxJob(job: DemoJob): InboxJob {
  return {
    id: job.id, sourceId: job.sourceId, company: job.company, title: job.title, url: job.url, applyUrl: job.applyUrl,
    locations: job.locations, published: job.published, firstSeen: job.firstSeen, postedAt: job.postedAt,
    role: job.role ?? null, seniority: job.seniority ?? null, regions: job.regions ?? [], openToUa: job.openToUa ?? null,
    salary: job.salary ?? null, stack: job.stack ?? [], flags: job.flags ?? [],
    remote: job.remote, viewed: !!job.viewed, matchKind: job.match.kind, score: job.match.kind === "skip" ? null : job.match.score,
  };
}

/** One page of a demo Inbox segment with the counts of all segments, like direct_inbox. */
export function demoInbox(filter: InboxFilter, cursor: FeedCursor | null, jobs: DemoJob[] = DEMO_JOBS): InboxPage {
  const base = jobs.filter((job) => passes(job, filter));
  const counts = Object.fromEntries(INBOX_SEGMENTS.map((s) => [s, base.filter((job) => inSegment(job, s, filter)).length])) as InboxCounts;
  const after = cursor ? (filter.sort === "posted" ? cursor.postedAt ?? cursor.firstSeen : cursor.firstSeen) : null;
  const list = base
    .filter((job) => inSegment(job, filter.segment, filter))
    .sort((a, b) => sortAt(b, filter).localeCompare(sortAt(a, filter)) || b.id.localeCompare(a.id))
    .filter((job) => !cursor || !after || sortAt(job, filter) < after || (sortAt(job, filter) === after && job.id < cursor.id))
    .slice(0, INBOX_PAGE)
    .map(toInboxJob);
  const last = list.at(-1);
  return {
    jobs: list,
    counts,
    nextCursor: list.length === INBOX_PAGE && last ? encodeCursor({ firstSeen: last.firstSeen, id: last.id, postedAt: last.postedAt ?? last.firstSeen }) : null,
  };
}
