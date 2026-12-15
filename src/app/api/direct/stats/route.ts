import { NextResponse } from "next/server";
import { HttpError, requireOwner } from "@/lib/direct/auth";
import * as db from "@/lib/direct/db";
import { scanRuns } from "@/lib/direct/github";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };

/** The «Статистика» numbers for the owner: counters now, up to `days` (1–366, default 90) days of history, and the scan runs on GitHub. */
export async function GET(request: Request): Promise<NextResponse> {
  try {
    requireOwner(request);
    const raw = Number(new URL(request.url).searchParams.get("days") ?? 90);
    const days = Number.isInteger(raw) ? Math.min(366, Math.max(1, raw)) : 90;
    // The GitHub runs are optional: without them the report still answers, with the reason.
    const [report, runs] = await Promise.all([
      db.statsReport(days),
      scanRuns().then((value) => ({ runs: value }), (e: unknown) => ({ runs: null, runsError: e instanceof Error ? e.message : String(e) })),
    ]);
    return NextResponse.json({ ...report, ...runs }, { headers: NO_STORE });
  } catch (e) {
    const status = e instanceof HttpError ? e.status : e instanceof db.DirectDbMissing ? 503 : 400;
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status, headers: NO_STORE });
  }
}
