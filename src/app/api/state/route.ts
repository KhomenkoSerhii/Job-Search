import { NextResponse } from "next/server";
import type { StatusMap } from "@/lib/types";
import { kvEnabled, kvGetJSON, kvSetJSON } from "@/lib/kv";
import { getUid, userKey, registerUid } from "@/lib/user";
import { mergeFavourites, type FavouriteMap } from "@/lib/favourites";

const MAX_SEEN = 30000;

export async function GET(request: Request): Promise<Response> {
  if (!kvEnabled()) return NextResponse.json({ enabled: false });

  const uid = getUid(request);
  const statusesKey = userKey(uid, "statuses");
  const seenKey = userKey(uid, "seen");
  const favouritesKey = userKey(uid, "favourites");

  const [statuses, seen, favourites] = await Promise.all([
    kvGetJSON<StatusMap>(statusesKey),
    kvGetJSON<string[]>(seenKey),
    kvGetJSON<FavouriteMap>(favouritesKey),
  ]);

  return NextResponse.json({
    enabled: true,
    statuses: statuses ?? {},
    seen: seen ?? [],
    favourites: favourites ?? {},
  });
}

interface PutBody {
  statuses?: StatusMap;
  seen?: string[];
  favourites?: FavouriteMap;
}

export async function PUT(request: Request): Promise<Response> {
  if (!kvEnabled()) return NextResponse.json({ enabled: false });

  const uid = getUid(request);
  const statusesKey = userKey(uid, "statuses");
  const seenKey = userKey(uid, "seen");
  const favouritesKey = userKey(uid, "favourites");

  // Each field merges independently, so a caller may send only the slice it owns
  // (the Resources tab PUTs just `favourites`). An omitted field defaults to an
  // empty value whose merge is a no-op, never a wipe.
  const body = (await request.json().catch(() => ({}))) as PutBody;
  const incomingStatuses = body.statuses ?? {};
  const incomingSeen = body.seen ?? [];
  const incomingFavourites = body.favourites ?? {};

  const [storedStatuses, storedSeen, storedFavourites] = await Promise.all([
    kvGetJSON<StatusMap>(statusesKey),
    kvGetJSON<string[]>(seenKey),
    kvGetJSON<FavouriteMap>(favouritesKey),
  ]);

  const mergedStatuses: StatusMap = { ...(storedStatuses ?? {}) };
  for (const [url, entry] of Object.entries(incomingStatuses)) {
    const existing = mergedStatuses[url];
    if (!existing || entry.ts >= existing.ts) {
      mergedStatuses[url] = entry;
    }
  }

  const mergedSeenSet = new Set([...(storedSeen ?? []), ...incomingSeen]);
  const mergedSeen = [...mergedSeenSet].slice(-MAX_SEEN);

  const mergedFavourites = mergeFavourites(storedFavourites ?? {}, incomingFavourites);

  await Promise.all([
    kvSetJSON(statusesKey, mergedStatuses),
    kvSetJSON(seenKey, mergedSeen),
    kvSetJSON(favouritesKey, mergedFavourites),
    registerUid(uid),
  ]);

  return NextResponse.json({
    enabled: true,
    statuses: mergedStatuses,
    seen: mergedSeen,
    favourites: mergedFavourites,
  });
}
