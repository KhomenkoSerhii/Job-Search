"use client";

import { useCallback, useEffect, useRef } from "react";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { getUserId } from "@/hooks/useUserId";
import {
  isFavourite as isFavouriteIn,
  mergeFavourites,
  toggleFavourite,
  type FavouriteMap,
} from "@/lib/favourites";

const KEY_FAVOURITES = "jobSearchBuilder.favourites.v1";
const EMPTY: FavouriteMap = {};
const PUSH_DEBOUNCE_MS = 2000;

// Owns shortlisted-resource state: local persistence plus best-effort cloud sync.
// The Resources tab consumes the returned helpers and knows nothing about storage
// or the network.
//
// Sync is deliberately self-contained rather than routed through JobsTab's
// existing state push: PUT /api/state merges each field independently, so a body
// carrying only `favourites` cannot disturb statuses or seen (covered by
// state-route.test.ts).
export function useFavourites(): {
  isFavourite: (id: string) => boolean;
  toggle: (id: string) => void;
} {
  const [map, setMap] = useLocalStorage<FavouriteMap>(KEY_FAVOURITES, EMPTY);

  // Pulled before we are allowed to push, so a first render never uploads an
  // empty map over a populated remote one.
  const pulledRef = useRef(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Pull once on mount and fold the remote map into the local one.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const r = await fetch("/api/state", { headers: { "x-user-id": getUserId() } });
        if (!r.ok) return;
        const data = (await r.json()) as { enabled?: boolean; favourites?: FavouriteMap };
        if (cancelled || !data.enabled || !data.favourites) return;
        // Remote is the incoming side, so it wins exact ts ties.
        setMap((prev) => mergeFavourites(prev, data.favourites as FavouriteMap));
      } catch {
        // KV unreachable or absent — the local map stays authoritative.
      } finally {
        if (!cancelled) pulledRef.current = true;
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Debounced push on change. Sends only this slice of state.
  useEffect(() => {
    if (!pulledRef.current) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      fetch("/api/state", {
        method: "PUT",
        headers: { "Content-Type": "application/json", "x-user-id": getUserId() },
        body: JSON.stringify({ favourites: map }),
      }).catch(() => {
        // best-effort: the local map is already persisted
      });
    }, PUSH_DEBOUNCE_MS);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [map]);

  const isFavourite = useCallback((id: string) => isFavouriteIn(map, id), [map]);

  const toggle = useCallback(
    (id: string) => setMap((prev) => toggleFavourite(prev, id, Date.now())),
    [setMap],
  );

  return { isFavourite, toggle };
}
