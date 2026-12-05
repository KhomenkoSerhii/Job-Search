import { NextResponse } from "next/server";
import { parseInboxQuery } from "@/lib/direct/inbox";
import { demoInbox } from "@/lib/demo/data";

export const dynamic = "force-dynamic";

// The guest's /api/direct/inbox (src/proxy.ts rewrites it here): demo data only.
const HEADERS = { "Cache-Control": "no-store", "X-Demo": "1" };

export function GET(request: Request): NextResponse {
  try {
    const { filter, cursor } = parseInboxQuery(new URL(request.url).searchParams);
    return NextResponse.json(demoInbox(filter, cursor), { headers: HEADERS });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status: 400, headers: HEADERS });
  }
}
