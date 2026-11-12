import type { DirectState } from "./types";
export const REFRESH_STALE_MS = 40 * 60 * 1000;
/** UI/guard status of a startups refresh: a "running" record older than 40 minutes counts as "stale" (the server may have restarted mid-run). */
export function refreshStatus(r: DirectState["startupsRefresh"], now = Date.now()): "idle" | "running" | "stale" | "done" | "error" {
  if (!r) return "idle";
  if (r.status !== "running") return r.status;
  return now - Date.parse(r.startedAt) < REFRESH_STALE_MS ? "running" : "stale";
}
