import { NextResponse } from "next/server";
import * as db from "@/lib/direct/db";
import { encodeCursor } from "@/lib/direct/feed";
import { guestOrOwner } from "@/lib/direct/guest-read";
import { INBOX_PAGE, parseInboxQuery, type InboxPage } from "@/lib/direct/inbox";
import { demoInbox } from "@/lib/demo/data";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// A guest's GET /api/direct/inbox (src/proxy.ts rewrites it here): the real Inbox, read only.
// Without a database (local runs, E2E) the made-up demo data.
const HEADERS = { "Cache-Control": "no-store", "X-Guest": "1" };

export async function GET(request: Request): Promise<NextResponse> {
  if (!guestOrOwner(request)) return NextResponse.json({ error: "Гостьовий час минув" }, { status: 401, headers: HEADERS });
  try {
    const { filter, cursor } = parseInboxQuery(new URL(request.url).searchParams);
    try {
      const { jobs, counts } = await db.inbox(filter, cursor, INBOX_PAGE);
      const last = jobs.at(-1);
      const body: InboxPage = {
        jobs,
        counts,
        nextCursor: jobs.length === INBOX_PAGE && last ? encodeCursor({ firstSeen: last.firstSeen, id: last.id, postedAt: last.postedAt ?? last.firstSeen }) : null,
      };
      return NextResponse.json(body, { headers: HEADERS });
    } catch (e) {
      if (e instanceof db.DirectDbMissing) return NextResponse.json(demoInbox(filter, cursor), { headers: HEADERS });
      throw e;
    }
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400, headers: HEADERS });
  }
}
