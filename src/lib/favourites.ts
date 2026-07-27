// Shortlisted resources on the «🌐 Resources» tab.
//
// Shape mirrors `statuses`: one timestamped entry per resource id, so two devices
// can be merged item by item. Un-favouriting writes `{ fav: false }` instead of
// deleting the key — without that tombstone a removal on one device would be
// resurrected by the next sync from another, which is exactly how a plain set
// union behaves (see `seen`) and why that is the wrong precedent here.

export interface FavouriteEntry {
  fav: boolean;
  ts: number;
}

// Keyed by JobResource.id.
export type FavouriteMap = Record<string, FavouriteEntry>;

// Per id, the entry with the greater `ts` wins. Ties go to `b`, matching the
// `incoming.ts >= stored.ts` rule the statuses merge already uses — so callers
// should pass the incoming/newer side as `b`.
export function mergeFavourites(a: FavouriteMap, b: FavouriteMap): FavouriteMap {
  const merged: FavouriteMap = { ...a };
  for (const [id, entry] of Object.entries(b)) {
    const existing = merged[id];
    if (!existing || entry.ts >= existing.ts) merged[id] = entry;
  }
  return merged;
}

export function isFavourite(map: FavouriteMap, id: string): boolean {
  return map[id]?.fav === true;
}

// Turning the map into an ordered list is deliberately not this module's job:
// both the order and the set of valid ids come from RESOURCE_CATEGORIES, so the
// Resources tab builds its section by walking that list and keeping what
// isFavourite() accepts. An id left over from a resource since removed from the
// directory therefore never renders, with no extra guard.
export function toggleFavourite(map: FavouriteMap, id: string, now: number): FavouriteMap {
  return { ...map, [id]: { fav: !isFavourite(map, id), ts: now } };
}
