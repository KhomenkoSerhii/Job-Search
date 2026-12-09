import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { GUEST_COOKIE } from "@/lib/app-gate";
import * as db from "@/lib/direct/db";
import { GUEST_DEVICE_COOKIE, GUEST_SESSION_MS, clientIp, guestKeys, guestToken } from "@/lib/direct/guest";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
const cookie = { httpOnly: true, secure: process.env.NODE_ENV !== "development", sameSite: "lax" as const, path: "/" };
const USED = "Гостьові 10 хвилин на сьогодні вже використано. Спробуй через добу або увійди з ключем.";

/**
 * Starts a guest visit: 10 minutes of the real vacancies, read only, once a day per IP address
 * and per device. Entering again during the visit keeps its end time; after it, the next visit
 * opens a day after the first one started.
 */
export async function POST(request: Request): Promise<NextResponse> {
  const secret = process.env.DIRECT_OWNER_SECRET ?? "";
  if (!secret) return NextResponse.json({ error: "Гостьовий вхід не налаштовано" }, { status: 503, headers: NO_STORE });
  const known = readCookie(request, GUEST_DEVICE_COOKIE);
  const device = known && /^[\w-]{8,64}$/.test(known) ? known : randomUUID();
  let started: number;
  try {
    started = await db.guestStart(guestKeys(clientIp(request), device, secret));
  } catch (e) {
    // Without a database (local runs, E2E) there is nothing to count visits in, and no real data either.
    if (!(e instanceof db.DirectDbMissing)) {
      console.error("[guest] start", e);
      return NextResponse.json({ error: "Гостьовий вхід тимчасово недоступний" }, { status: 503, headers: NO_STORE });
    }
    started = Date.now();
  }
  const expires = started + GUEST_SESSION_MS;
  const left = expires - Date.now();
  const response = left > 0
    ? NextResponse.json({ ok: true, expiresAt: new Date(expires).toISOString() }, { headers: NO_STORE })
    : NextResponse.json({ error: USED }, { status: 429, headers: NO_STORE });
  response.cookies.set(GUEST_DEVICE_COOKIE, device, { ...cookie, maxAge: 365 * 86400 });
  if (left > 0) response.cookies.set(GUEST_COOKIE, guestToken(expires, secret), { ...cookie, maxAge: Math.ceil(left / 1000) });
  return response;
}

/** Leaves the guest mode. The device cookie stays, so leaving does not reset the daily limit. */
export function DELETE(): NextResponse {
  const response = NextResponse.json({ ok: true }, { headers: NO_STORE });
  response.cookies.set(GUEST_COOKIE, "", { ...cookie, maxAge: 0 });
  return response;
}

function readCookie(request: Request, name: string): string | null {
  for (const part of (request.headers.get("cookie") ?? "").split(";")) {
    const [key, ...rest] = part.trim().split("=");
    if (key === name) return rest.join("=");
  }
  return null;
}
