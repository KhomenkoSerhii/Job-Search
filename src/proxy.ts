import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { GUEST_COOKIE, gate, guestReadPath } from "@/lib/app-gate";
import { isOwner } from "@/lib/direct/auth";
import { guestExpiry } from "@/lib/direct/guest";

// The whole app is behind the owner key (DIRECT_OWNER_SECRET). This runs on the server
// before any page or route, so a request without the owner cookie never gets the app's
// HTML or data: pages redirect to /login, API routes answer 401. With no key configured,
// nothing is reachable. A guest (POST /api/guest, 10 minutes) gets the pages and the guest
// read routes: the real vacancies, read only; the real data routes keep refusing guests.
export function proxy(request: NextRequest): Response {
  const { pathname, search } = request.nextUrl;
  const guestCookie = request.cookies.get(GUEST_COOKIE)?.value;
  const decision = gate({
    pathname,
    method: request.method,
    owner: isOwner(request),
    guest: guestExpiry(guestCookie) !== null,
    bearer: (request.headers.get("authorization") ?? "").startsWith("Bearer "),
    telegramSecret: request.headers.has("x-telegram-bot-api-secret-token"),
  });
  if (decision === "allow") return NextResponse.next();
  const noStore = { "Cache-Control": "no-store" };
  if (decision === "unauthorized") {
    return NextResponse.json({ error: "Потрібен вхід" }, { status: 401, headers: noStore });
  }
  if (decision === "forbidden") {
    return NextResponse.json({ error: "Недоступно в гостьовому режимі" }, { status: 403, headers: noStore });
  }
  if (decision === "guest-read") {
    return NextResponse.rewrite(new URL(guestReadPath(pathname)! + search, request.url));
  }
  const login = new URL("/login", request.url);
  // A guest whose 10 minutes ran out is told so on the login page.
  if (guestCookie) login.searchParams.set("guest", "expired");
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
