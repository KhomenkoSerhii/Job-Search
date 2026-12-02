import type { StatusMap } from "./types";

// Merging job statuses between devices. A status map has no trace of a deleted entry, so a
// plain union would bring it back from any older copy; removals are therefore kept next to
// it as "url -> time removed" and an entry survives only if it changed after its removal.

export type RemovedMap = Record<string, number>;

const MAX_REMOVED = 5000;

export function mergeRemoved(a: RemovedMap, b: RemovedMap): RemovedMap {
  const merged: RemovedMap = { ...a };
  for (const [url, ts] of Object.entries(b)) merged[url] = Math.max(merged[url] ?? 0, ts);
  const entries = Object.entries(merged);
  return entries.length <= MAX_REMOVED ? merged : Object.fromEntries(entries.sort((x, y) => y[1] - x[1]).slice(0, MAX_REMOVED));
}

/** Per url the newer entry wins (ties go to `b`), then removed entries are dropped. */
export function mergeStatuses(a: StatusMap, b: StatusMap, removed: RemovedMap): StatusMap {
  const merged: StatusMap = { ...a };
  for (const [url, entry] of Object.entries(b)) {
    const existing = merged[url];
    if (!existing || entry.ts >= existing.ts) merged[url] = entry;
  }
  for (const [url, ts] of Object.entries(removed)) {
    if (merged[url] && merged[url].ts <= ts) delete merged[url];
  }
  return merged;
}

/** Records the entries of `before` that are missing in `after`. */
export function trackRemoved(before: StatusMap, after: StatusMap, removed: RemovedMap, now: number): RemovedMap {
  const gone = Object.keys(before).filter((url) => !after[url]);
  return gone.length ? mergeRemoved(removed, Object.fromEntries(gone.map((url) => [url, now]))) : removed;
}
