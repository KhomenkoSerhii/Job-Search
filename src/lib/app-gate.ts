// Which requests may reach the app. The whole app is private to the owner: without the
// owner cookie the server returns neither the app's pages nor any data (see src/proxy.ts).

export type GateDecision = "allow" | "login" | "unauthorized";

/** Reachable without the key: the login page and its endpoint, plus icons and robots.txt. */
const PUBLIC = new Set(["/login", "/api/direct/login", "/robots.txt", "/favicon.ico", "/icon.svg", "/apple-icon", "/manifest.webmanifest"]);

/**
 * Machine callers that carry their own secret (Vercel cron, the Supabase cron tick, the
 * apply worker, the Telegram webhook). They pass the gate only with that header present;
 * each route then checks the secret itself.
 */
const MACHINE_PREFIXES = ["/api/cron", "/api/telegram", "/api/direct"];

export function gate(input: { pathname: string; owner: boolean; bearer: boolean; telegramSecret: boolean }): GateDecision {
  const { pathname, owner } = input;
  if (owner || PUBLIC.has(pathname)) return "allow";
  const machine = MACHINE_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + "/"));
  if (machine && (input.bearer || (pathname.startsWith("/api/telegram") && input.telegramSecret))) return "allow";
  return pathname === "/api" || pathname.startsWith("/api/") ? "unauthorized" : "login";
}

/** Where to go after logging in: a same-site path only, never another origin. */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\") || next.startsWith("/login")) return "/";
  return next;
}
