import { createHmac, timingSafeEqual } from "node:crypto";

// Auth for the Direct monitor API. Three kinds of caller:
// - owner: the single human owner, identified by a signed cookie
// - worker: the local/worker process, identified by a bearer token
// - cron: Vercel Cron, identified by a bearer secret
// Env is read inside each function (not at module load) so tests can change it.

export const OWNER_COOKIE = "direct_owner";
const OWNER_MESSAGE = "direct-owner-v1";

export function ownerToken(secret: string): string {
  return createHmac("sha256", secret).update(OWNER_MESSAGE).digest("hex");
}

// Constant-time comparison. Returns false when either side is empty.
export function checkSecret(given: string, expected: string): boolean {
  if (!given || !expected) return false;
  const a = Buffer.from(given, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

/**
 * Every value of a cookie. A browser sends several cookies with one name when they were set
 * for different paths (an old login cookie for /api/direct next to the current one for /),
 * the more specific path first, so the first one may be stale.
 */
function readCookies(request: Request, name: string): string[] {
  const header = request.headers.get("cookie");
  if (!header) return [];
  const values: string[] = [];
  for (const part of header.split(";")) {
    const trimmed = part.trim();
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    if (trimmed.slice(0, eq) === name) values.push(trimmed.slice(eq + 1));
  }
  return values;
}

function readBearer(request: Request): string {
  const header = request.headers.get("authorization") ?? "";
  return header.startsWith("Bearer ") ? header.slice("Bearer ".length) : "";
}

export function isOwner(request: Request): boolean {
  const secret = process.env.DIRECT_OWNER_SECRET ?? "";
  if (!secret) return false;
  const expected = ownerToken(secret);
  return readCookies(request, OWNER_COOKIE).some((cookie) => checkSecret(cookie, expected));
}

export function isWorker(request: Request): boolean {
  return checkSecret(readBearer(request), process.env.DIRECT_WORKER_TOKEN ?? "");
}

export function isCron(request: Request): boolean {
  return checkSecret(readBearer(request), process.env.DIRECT_CRON_SECRET ?? "");
}

export class HttpError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "HttpError";
    this.status = status;
  }
}

export function requireOwner(request: Request): void {
  if (!isOwner(request)) {
    throw new HttpError(401, "Потрібен вхід");
  }
}
