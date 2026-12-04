import { NextResponse } from 'next/server';
import { OWNER_COOKIE, checkSecret, ownerToken } from '@/lib/direct/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'no-store' };
// The owner cookie opens the whole app (src/proxy.ts), so it is sent with every request.
const COOKIE_PATH = '/';
// Where the cookie lived before the whole app was locked; cleared on logout too.
const OLD_COOKIE_PATH = '/api/direct';

function clearOldCookie(response: NextResponse): void {
  response.headers.append('Set-Cookie', `${OWNER_COOKIE}=; Path=${OLD_COOKIE_PATH}; Max-Age=0; HttpOnly; Secure; SameSite=Strict`);
}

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
  // A login cookie from before the whole app was locked would be sent first to /api/direct.
  clearOldCookie(response);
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
  clearOldCookie(response);
  return response;
}
