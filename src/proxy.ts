import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";

// Базова basic-auth для захисту дев/preview-деплоїв. env BASIC_AUTH формату
// "user:pass"; якщо не задано — пропускаємо все. /api/cron, /api/telegram і
// /api/direct мають власні секрети (CRON_SECRET / TELEGRAM_WEBHOOK_SECRET /
// Direct owner/worker/cron auth) — завжди пропускаємо їх тут, щоб не заважати
// Vercel Cron, Telegram-вебхуку і Direct-монітору.
export function proxy(request: NextRequest): Response {
  const basicAuth = process.env.BASIC_AUTH;
  if (!basicAuth) return NextResponse.next();

  const { pathname } = request.nextUrl;
  if (
    pathname.startsWith("/api/cron") ||
    pathname.startsWith("/api/telegram") ||
    pathname.startsWith("/api/direct")
  ) {
    return NextResponse.next();
  }

  const [expectedUser, expectedPass] = basicAuth.split(":");
  const authHeader = request.headers.get("authorization");

  if (authHeader?.startsWith("Basic ")) {
    const decoded = atob(authHeader.slice("Basic ".length));
    const sepIdx = decoded.indexOf(":");
    const user = sepIdx === -1 ? decoded : decoded.slice(0, sepIdx);
    const pass = sepIdx === -1 ? "" : decoded.slice(sepIdx + 1);
    if (user === expectedUser && pass === expectedPass) {
      return NextResponse.next();
    }
  }

  return new Response("Unauthorized", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="jobsearch"' },
  });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
