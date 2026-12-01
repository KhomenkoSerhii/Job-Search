/**
 * Deduplicates catalog sources by id. Several catalog rows can share one site
 * (e.g. "Capgemini Engineering" and "Capgemini Engineering Ukraine"); the later
 * row wins as before, but an earlier row's DOU slug is kept when the winner has
 * none, so the DOU fallback is not lost.
 */
export function dedupeSources<T extends { id: string; dou?: string }>(sources: T[]): T[] {
  const byId = new Map<string, T>();
  for (const source of sources) {
    const previous = byId.get(source.id);
    byId.set(source.id, previous?.dou && !source.dou ? { ...source, dou: previous.dou } : source);
  }
  return [...byId.values()];
}

/** DOU slug per source id; a non-empty slug is never overwritten by an empty one. */
export function douSlugsById(rows: { id: string; dou: string }[]): Map<string, string> {
  const slugs = new Map<string, string>();
  for (const row of rows) if (row.dou || !slugs.has(row.id)) slugs.set(row.id, row.dou);
  return slugs;
}
