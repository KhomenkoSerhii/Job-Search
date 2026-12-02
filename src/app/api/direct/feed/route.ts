import { NextResponse } from "next/server";
import { HttpError, requireOwner } from "@/lib/direct/auth";
import * as db from "@/lib/direct/db";
import { FEED_PAGE, encodeCursor, parseFeedQuery, type FeedPage } from "@/lib/direct/feed";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(request: Request): Promise<NextResponse> {
  try {
    requireOwner(request);
    const { filter, cursor } = parseFeedQuery(new URL(request.url).searchParams);
    const { jobs, total } = await db.feed(filter, cursor, FEED_PAGE);
    const last = jobs.at(-1);
    const body: FeedPage = {
      jobs,
      total,
      nextCursor: jobs.length === FEED_PAGE && last ? encodeCursor({ firstSeen: last.firstSeen, id: last.id, postedAt: last.postedAt ?? last.firstSeen }) : null,
    };
    return NextResponse.json(body, { headers: NO_STORE });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : e instanceof db.DirectDbMissing ? 503 : 400;
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status, headers: NO_STORE });
  }
}
