import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { GUEST_COOKIE, demoPath, gate } from "@/lib/app-gate";
import { isOwner } from "@/lib/direct/auth";

// The whole app is behind the owner key (DIRECT_OWNER_SECRET). This runs on the server
// before any page or route, so a request without the owner cookie never gets the app's
// HTML or data: pages redirect to /login, API routes answer 401. With no key configured,
// nothing is reachable. A guest (demo mode, POST /api/guest) gets the pages and reads served
// from the demo data; the real data routes keep refusing guests on their own.
export function proxy(request: NextRequest): Response {
  const { pathname, search } = request.nextUrl;
  const decision = gate({
    pathname,
    method: request.method,
    owner: isOwner(request),
    guest: request.cookies.get(GUEST_COOKIE)?.value === "1",
    bearer: (request.headers.get("authorization") ?? "").startsWith("Bearer "),
    telegramSecret: request.headers.has("x-telegram-bot-api-secret-token"),
  });
  if (decision === "allow") return NextResponse.next();
  const noStore = { "Cache-Control": "no-store" };
  if (decision === "unauthorized") {
    return NextResponse.json({ error: "Потрібен вхід" }, { status: 401, headers: noStore });
  }
  if (decision === "forbidden") {
    return NextResponse.json({ error: "Недоступно в демо-режимі" }, { status: 403, headers: noStore });
  }
  if (decision === "demo") {
    return NextResponse.rewrite(new URL(demoPath(pathname)! + search, request.url));
  }
  const login = new URL("/login", request.url);
  if (pathname !== "/") login.searchParams.set("next", pathname + search);
  else if (search) login.searchParams.set("next", "/" + search);
  const response = NextResponse.redirect(login);
  response.headers.set("Cache-Control", "no-store");
  return response;
}

export const config = {
  // Everything except the build's own static files (JS/CSS chunks carry no data).
  matcher: ["/((?!_next/static|_next/image).*)"],
};
