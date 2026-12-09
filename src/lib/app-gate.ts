// Which requests may reach the app. The whole app is private to the owner: without the
// owner cookie the server returns neither the app's pages nor any data (see src/proxy.ts).

/**
 * allow: pass on; login: send a page request to /login; unauthorized: 401 for an API call;
 * forbidden: 403, a guest asking for something guests may not do; guest-read: answer a guest's
 * read from its guest route instead (see guestReadPath).
 */
export type GateDecision = "allow" | "login" | "unauthorized" | "forbidden" | "guest-read";

/**
 * Cookie of the guest mode, set by POST /api/guest: a signed token with its end time
 * (src/lib/direct/guest.ts). It never grants owner access.
 */
export const GUEST_COOKIE = "jsb_guest";

/**
 * Reachable without the key: the login page and its endpoint, the guest switch, plus icons
 * and robots.txt.
 */
const PUBLIC = new Set(["/login", "/api/direct/login", "/api/guest", "/robots.txt", "/favicon.ico", "/icon.svg", "/apple-icon", "/manifest.webmanifest"]);

/**
 * Reads a guest may make, answered by the guest routes: the real vacancies, read only, without
 * the personal data. Real routes keep refusing guests on their own (they require the owner cookie).
 */
const GUEST_READS: Record<string, string> = {
  "/api/direct": "/api/guest/direct",
  "/api/direct/inbox": "/api/guest/inbox",
};

/** The guest route that answers a guest's read of `pathname`, if there is one. */
export function guestReadPath(pathname: string): string | null {
  return Object.hasOwn(GUEST_READS, pathname) ? GUEST_READS[pathname] : null;
}

/**
 * Machine callers that carry their own secret (Vercel cron, the Supabase cron tick, the
 * apply worker, the Telegram webhook). They pass the gate only with that header present;
 * each route then checks the secret itself.
 */
const MACHINE_PREFIXES = ["/api/cron", "/api/telegram", "/api/direct"];

export function gate(input: {
  pathname: string;
  method?: string;
  owner: boolean;
  guest?: boolean;
  bearer: boolean;
  telegramSecret: boolean;
}): GateDecision {
  const { pathname, owner } = input;
  if (owner || PUBLIC.has(pathname)) return "allow";
  const machine = MACHINE_PREFIXES.some((p) => pathname === p || pathname.startsWith(p + "/"));
  if (machine && (input.bearer || (pathname.startsWith("/api/telegram") && input.telegramSecret))) return "allow";
  const api = pathname === "/api" || pathname.startsWith("/api/");
  if (input.guest) {
    if (!api) return "allow";
    const read = (input.method ?? "GET").toUpperCase() === "GET";
    if (read && guestReadPath(pathname)) return "guest-read";
    if (read && pathname.startsWith("/api/guest/")) return "allow";
    // Writes, scans, settings, AI, job-board fetches, Telegram and sync: not for guests.
    return "forbidden";
  }
  return api ? "unauthorized" : "login";
}

/** Where to go after logging in: a same-site path only, never another origin. */
export function safeNext(next: string | null | undefined): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\") || next.startsWith("/login")) return "/";
  return next;
}
