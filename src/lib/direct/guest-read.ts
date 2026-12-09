import { GUEST_COOKIE } from "../app-gate.ts";
import { isOwner } from "./auth.ts";
import { guestExpiry } from "./guest.ts";
import type { DirectSnapshot } from "./types.ts";

/** A guest with a valid, unexpired visit (or the owner): who the guest read routes answer. */
export function guestOrOwner(request: Request): boolean {
  if (isOwner(request)) return true;
  const token = (request.headers.get("cookie") ?? "").split(";").map((p) => p.trim()).find((p) => p.startsWith(`${GUEST_COOKIE}=`))?.slice(GUEST_COOKIE.length + 1);
  return guestExpiry(token) !== null;
}

const NO_CANDIDATE = { name: "", email: "", phone: "", linkedin: "", github: "", location: "", resumeName: "" };

/** The snapshot without what is personal: the application data, the applications and the CV. */
export function guestSnapshot(snapshot: DirectSnapshot): DirectSnapshot {
  return { ...snapshot, candidate: NO_CANDIDATE, applications: [] };
}
