import { NextResponse } from 'next/server';
import { isCron, isOwner } from '@/lib/direct/auth';
import { DirectDbMissing } from '@/lib/direct/db';
import { dispatchWorkflow, shouldStartGithubScan } from '@/lib/direct/github';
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
    // One lane when the body names it: the owner's UI pump, and the Supabase cron, which
    // scans only the main lane since the startup lane runs in GitHub Actions. Else both.
    let lane: Lane | undefined;
    const body = (await request.json().catch(() => null)) as { lane?: unknown } | null;
    if (body?.lane === 'main' || body?.lane === 'startups') lane = body.lane;
    // Full scans run in GitHub Actions, never here.
    const lanes = await tick({ source: isCron(request) ? 'cron' : 'owner', fullScans: false, ...(lane ? { lanes: [lane] } : {}) });
    if (isCron(request) && shouldStartGithubScan(new Date())) {
      // A failed start must not fail the tick; the next one tries again in 20 min.
      await dispatchWorkflow('direct-scan.yml', { lanes: 'auto' }).catch((e: unknown) => console.error('[direct tick] GitHub scan', e));
    }
    return NextResponse.json({ lanes }, { headers: NO_STORE });
  } catch (e) {
    const status = e instanceof DirectDbMissing ? 503 : 400;
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status, headers: NO_STORE });
  }
}

// pg_net posts; GET allows a manual curl.
export const POST = run;
export const GET = run;
