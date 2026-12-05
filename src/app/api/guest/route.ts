import { NextResponse } from "next/server";
import { GUEST_COOKIE } from "@/lib/app-gate";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store" };
const cookie = { httpOnly: true, secure: process.env.NODE_ENV !== "development", sameSite: "lax" as const, path: "/" };

/** Enters the demo mode: the app with made-up data, no real data and no changes. */
export function POST(): NextResponse {
  const response = NextResponse.json({ ok: true }, { headers: NO_STORE });
  response.cookies.set(GUEST_COOKIE, "1", { ...cookie, maxAge: 7 * 86400 });
  return response;
}

/** Leaves the demo mode. */
export function DELETE(): NextResponse {
  const response = NextResponse.json({ ok: true }, { headers: NO_STORE });
  response.cookies.set(GUEST_COOKIE, "", { ...cookie, maxAge: 0 });
  return response;
}
