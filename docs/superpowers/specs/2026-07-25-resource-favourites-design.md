# Resource Favourites (Shortlist) - Design

Let the user shortlist entries on the Resources tab and surface them in a
"Favourites" section pinned above the categories.

## Motivation

The Resources tab is a flat directory of ~40 job boards across 6 categories. In
practice a person settles on a handful they actually check, and re-finds them by
scanning the whole list every time. A shortlist turns the directory into a
personal working set without hiding anything.

## Decisions taken up front

- **Presentation:** a dedicated "Favourites" section at the top. A favourited
  resource *also* stays in its own category, so the card appears twice. That
  duplication was accepted deliberately - it keeps categories complete and avoids
  entries silently vanishing from where the user expects them.
- **Persistence:** localStorage, plus the backup export/import file, plus cloud
  sync through `/api/state` (the same tier as job statuses).
- **Star visibility:** always visible, never hover-only. Hover-only reads cleaner
  but is unreachable on touch, and this list is browsed on a phone.

## Data model

Mirrors the existing `statuses` shape - per-item, timestamped:

```ts
type FavouriteEntry = { fav: boolean; ts: number };
type FavouriteMap = Record<string, FavouriteEntry>; // keyed by JobResource.id
```

Un-favouriting writes `{ fav: false, ts: <now> }` rather than deleting the key.
Without that tombstone a removal on one device would be resurrected by the next
sync from another - the failure mode of a plain set union, which is how `seen`
merges and why `seen` is the wrong precedent here.

Storage key: `jobSearchBuilder.favourites.v1`, following the existing
`jobSearchBuilder.*.vN` convention.

No size cap. The resource list is static and small (~40 entries), so both the map
and its tombstones are bounded by that.

## New files

**`src/lib/favourites.ts`** - pure logic, no React, no storage:

- `mergeFavourites(a: FavouriteMap, b: FavouriteMap): FavouriteMap` - per id, the
  entry with the greater `ts` wins; ties resolve to `b`, matching the `>=` rule
  the statuses merge already uses.
- `isFavourite(map: FavouriteMap, id: string): boolean` - the latest entry for
  that id has `fav: true`.

Turning the map into a *list* is deliberately not this module's job: the order and
the set of valid ids both come from `RESOURCE_CATEGORIES`, so `ResourcesTab`
derives the section by walking the canonical list and keeping the entries
`isFavourite` accepts. That also means an id left over from a resource since
removed from the directory simply never renders, with no extra guard.

Being free of React and I/O, this is the part that carries the merge rules and
the part worth unit-testing.

**`src/hooks/useFavourites.ts`** - the single owner of favourite state:

- local state through `useLocalStorage<FavouriteMap>` (SSR-safe via
  `useSyncExternalStore`, so no hydration mismatch and no mount effect)
- `toggle(id)` - flips `fav` and stamps `ts`
- on mount: `GET /api/state`, merge the remote map into the local one, persist
- debounced `PUT /api/state` when the map changes, sending only `favourites`

Returns `{ isFavourite(id), toggle(id), ids }`. `ResourcesTab` consumes that and
knows nothing about the network or storage.

## Server changes

**`src/app/api/state/route.ts`** - add a third synced field beside statuses and
seen, under `userKey(uid, "favourites")`:

- `GET` returns `favourites` alongside the existing fields
- `PUT` accepts `favourites` and merges with `mergeFavourites`

A favourites-only `PUT` is safe against the existing fields, which is what lets
Resources sync itself without touching JobsTab: `body.statuses ?? {}` merges to
the stored statuses unchanged, and `body.seen ?? []` unions to the stored seen
unchanged. Verified by reading the merge code, and covered by a test.

## UI

### The star cannot live inside the card

The card was just turned into a single `<a>` so the whole block is clickable. An
`<a>` may not contain interactive descendants, so a `<button>` inside it is
invalid HTML and its clicks would fight the link. The star therefore becomes a
*sibling* of the link inside a positioned wrapper:

```
<div class="group relative">
  <a class="block … group-hover:border-(--accent)"> … card body … </a>
  <button class="absolute top-3 right-3" aria-pressed=…> ★ </button>
</div>
```

Two details this buys:

- `group-hover` rather than `hover` on the link, so the card's border still
  highlights while the cursor is over the star.
- the star's own hit area does not open the site.

The resource name gets `pr-7` so long names cannot slide under the star. Icon is
lucide's `Star`, already used by BoardTab - filled and accent-coloured when on,
outline and muted when off. `aria-pressed` carries the state, and the accessible
label switches between `resources.favouriteAdd` / `resources.favouriteRemove`.

### The Favourites section

Rendered above the category list and only when non-empty, reusing `ResourceCard`.
Heading follows the existing uppercase muted `<h3>` style used by categories.

Two behaviours worth stating because either could reasonably have gone the other
way:

- **Order is the canonical `RESOURCE_CATEGORIES` order**, not insertion order.
  Insertion order would make cards jump position on every toggle.
- **Active tag filters apply to the Favourites section too.** A tag filter reads
  as a global "show only these", so exempting favourites would be surprising.

## Backup integration

`BackupFile` gains `favourites?: FavouriteMap`. Export writes the current map;
import merges with `mergeFavourites`, the same per-`ts` rule used for statuses, so
importing an older backup cannot silently undo newer changes.

## i18n

New keys in both `uk.ts` and `en.ts`: `resources.favourites` (section heading),
`resources.favouriteAdd`, `resources.favouriteRemove` (button labels/titles).

## Error handling

- Cloud sync is best-effort: a failed `GET` or `PUT` leaves the local map
  authoritative and the UI fully usable, matching how JobsTab treats KV being
  absent or unreachable.
- `useLocalStorage` already wraps storage access in try/catch.
- An id left in a stored map for a resource that no longer exists in the directory
  is simply never rendered, because the section is built by walking
  `RESOURCE_CATEGORIES` rather than the map.

## Testing

Unit tests for `src/lib/favourites.ts`:

- newer `ts` wins in both directions
- a `fav: false` tombstone beats an older `fav: true`, and an older tombstone
  loses to a newer `fav: true`
- disjoint maps union cleanly; empty inputs are identities
- `isFavourite` returns false for a tombstone and for an id absent from the map

Plus a test that a favourites-only `PUT` body leaves stored statuses and seen
untouched, since that property is what the module boundary rests on.

Browser verification: toggling on and off, the section appearing and disappearing,
survival across reload, clicking the star not navigating, clicking anywhere else
still navigating, and both themes.

## Deliberately out of scope

`ResourcesTab` will issue its own `GET /api/state` on mount, so two tabs fetch it
independently. Deduplicating that means extracting sync into a shared module and
editing JobsTab's state model - already flagged as a separate, riskier follow-up.
One extra idempotent GET is cheaper than that risk.
