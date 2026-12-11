import type { StatusMap } from "../types.ts";

/** The owner's work on the Board, counted from the status map (hidden jobs are not on the Board). */
export function boardCounts(map: StatusMap): { inBoard: number; starred: number; applied: number; interviews: number; offers: number } {
  const entries = Object.values(map ?? {});
  const count = (...statuses: string[]) => entries.filter((e) => statuses.includes(e?.status)).length;
  return {
    inBoard: entries.filter((e) => e && e.status !== "hidden").length,
    starred: count("star"),
    // Everything that went past «applied» was applied to first.
    applied: count("applied", "screening", "interview", "offer", "rejected"),
    interviews: count("interview", "offer"),
    offers: count("offer"),
  };
}
