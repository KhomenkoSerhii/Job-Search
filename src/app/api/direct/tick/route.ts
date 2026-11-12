import { NextResponse } from 'next/server';
import { isCron, isOwner } from '@/lib/direct/auth';
import { DirectDbMissing } from '@/lib/direct/db';
import { tick } from '@/lib/direct/monitor';

export const runtime = 'nodejs';
export const maxDuration = 120;
export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };

async function run(request: Request): Promise<NextResponse> {
  if (!isCron(request) && !isOwner(request)) {
    return NextResponse.json({ error: 'Потрібен вхід' }, { status: 401, headers: NO_STORE });
  }
  try {
    return NextResponse.json({ lanes: await tick() }, { headers: NO_STORE });
  } catch (e) {
    const status = e instanceof DirectDbMissing ? 503 : 400;
    return NextResponse.json({ error: e instanceof Error ? e.message : String(e) }, { status, headers: NO_STORE });
  }
}

// pg_net posts; GET allows a manual curl.
export const POST = run;
export const GET = run;
