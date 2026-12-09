import { createHmac } from "node:crypto";
import { checkSecret } from "./auth.ts";

// Guest access: 10 minutes of the real vacancies, read only, once a day per IP address and per
// device. The guest cookie is a token "<expires ms>.<hmac>" signed with the owner key, so it
// cannot be forged or extended in the browser; src/proxy.ts and the guest routes check it.

/** How long one guest visit lasts. */
export const GUEST_SESSION_MS = 10 * 60_000;
/** How often an IP address or a device may start a guest visit. */
export const GUEST_EVERY_MS = 24 * 3600_000;
/** Long-lived random id of the browser, so a new IP address alone does not start a new visit. */
export const GUEST_DEVICE_COOKIE = "jsb_device";

const MESSAGE = "direct-guest-v1";
const ownerSecret = () => process.env.DIRECT_OWNER_SECRET ?? "";

function signature(expires: number, secret: string): string {
  return createHmac("sha256", secret).update(`${MESSAGE}.${expires}`).digest("hex");
}

/** The guest cookie value for a visit that ends at `expires` (ms). */
export function guestToken(expires: number, secret = ownerSecret()): string {
  return `${expires}.${signature(expires, secret)}`;
}

/** When the guest visit of this cookie ends, or null if the cookie is forged, malformed or expired. */
export function guestExpiry(token: string | undefined | null, now = Date.now(), secret = ownerSecret()): number | null {
  if (!token || !secret) return null;
  const dot = token.indexOf(".");
  const expires = Number(token.slice(0, dot));
  if (dot < 1 || !Number.isSafeInteger(expires) || expires <= now) return null;
  return checkSecret(token.slice(dot + 1), signature(expires, secret)) ? expires : null;
}

/** The client's IP address as the host reports it (Netlify, then the usual proxy headers). */
export function clientIp(request: Request): string | null {
  const h = request.headers;
  const ip = h.get("x-nf-client-connection-ip") ?? h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip");
  return ip?.trim() || null;
}

/**
 * The keys a guest visit is counted under: the IP address and the device id. Both are hashed with
 * the owner key, so the database never holds a raw IP address.
 */
export function guestKeys(ip: string | null, device: string, secret = ownerSecret()): string[] {
  const hash = (value: string) => createHmac("sha256", secret).update(`${MESSAGE}.key.${value}`).digest("hex").slice(0, 32);
  return [...(ip ? [`ip:${hash(ip)}`] : []), `dev:${hash(device)}`];
}
