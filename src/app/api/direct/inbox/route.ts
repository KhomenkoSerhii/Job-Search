import { NextResponse } from "next/server";
import { HttpError, requireOwner } from "@/lib/direct/auth";
import * as db from "@/lib/direct/db";
import { encodeCursor } from "@/lib/direct/feed";
import { INBOX_PAGE, parseInboxQuery, type InboxPage } from "@/lib/direct/inbox";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(request: Request): Promise<NextResponse> {
  try {
    requireOwner(request);
    const { filter, cursor } = parseInboxQuery(new URL(request.url).searchParams);
    const { jobs, counts } = await db.inbox(filter, cursor, INBOX_PAGE);
    const last = jobs.at(-1);
    const body: InboxPage = {
      jobs,
      counts,
      nextCursor: jobs.length === INBOX_PAGE && last ? encodeCursor({ firstSeen: last.firstSeen, id: last.id, postedAt: last.postedAt ?? last.firstSeen }) : null,
    };
    return NextResponse.json(body, { headers: NO_STORE });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : e instanceof db.DirectDbMissing ? 503 : 400;
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status, headers: NO_STORE });
  }
}
