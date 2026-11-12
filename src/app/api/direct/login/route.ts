import { NextResponse } from 'next/server';
import { OWNER_COOKIE, checkSecret, ownerToken } from '@/lib/direct/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };
const COOKIE_PATH = '/api/direct';

export async function POST(request: Request): Promise<NextResponse> {
  let secret = '';
  try {
    const body = await request.json();
    if (typeof body?.secret === 'string') secret = body.secret;
  } catch {
    // Invalid JSON is treated as a wrong secret.
  }
  const expected = process.env.DIRECT_OWNER_SECRET ?? '';
  if (!checkSecret(secret, expected)) {
    await new Promise((resolve) => setTimeout(resolve, 500));
    return NextResponse.json({ error: 'Невірний секрет' }, { status: 401, headers: NO_STORE });
  }
  const response = NextResponse.json({ ok: true }, { headers: NO_STORE });
  response.cookies.set(OWNER_COOKIE, ownerToken(secret), {
    httpOnly: true,
    secure: process.env.NODE_ENV !== 'development',
    sameSite: 'strict',
    path: COOKIE_PATH,
    maxAge: 30 * 86400,
  });
  return response;
}

export async function DELETE(): Promise<NextResponse> {
  const response = NextResponse.json({ ok: true }, { headers: NO_STORE });
  response.cookies.set(OWNER_COOKIE, '', {
    httpOnly: true,
    secure: process.env.NODE_ENV !== 'development',
    sameSite: 'strict',
    path: COOKIE_PATH,
    maxAge: 0,
  });
  return response;
}
