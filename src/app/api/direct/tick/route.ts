import { NextResponse } from 'next/server';
import { isCron, isOwner } from '@/lib/direct/auth';
import { DirectDbMissing } from '@/lib/direct/db';
import { tick } from '@/lib/direct/monitor';
import type { Lane } from '@/lib/direct/types';

export const runtime = 'nodejs';
export const maxDuration = 120;
export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

async function run(request: Request): Promise<NextResponse> {
  if (!isCron(request) && !isOwner(request)) {
    return NextResponse.json({ error: 'Потрібен вхід' }, { status: 401, headers: NO_STORE });
  }
  try {
    // A manual tick (curl with the cron secret, or the owner). Scheduled scans no longer come
    // here: the Supabase cron starts them in GitHub Actions (migration 0015). One lane when the
    // body names it, else both.
    let lane: Lane | undefined;
    const body = (await request.json().catch(() => null)) as { lane?: unknown } | null;
    if (body?.lane === 'main' || body?.lane === 'startups') lane = body.lane;
    // Full scans run in GitHub Actions, never here.
    const lanes = await tick({ source: isCron(request) ? 'cron' : 'owner', fullScans: false, ...(lane ? { lanes: [lane] } : {}) });
    return NextResponse.json({ lanes }, { headers: NO_STORE });
  } catch (e) {
    const status = e instanceof DirectDbMissing ? 503 : 400;
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status, headers: NO_STORE });
  }
}

// pg_net posts; GET allows a manual curl.
export const POST = run;
export const GET = run;
