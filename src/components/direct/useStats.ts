"use client";

import { useQuery } from "@tanstack/react-query";
import type { StatsReport } from "@/lib/direct/stats";
import { directKeys } from "./useDirectData";

/** The «Статистика» numbers (owner only). The counters change slowly: refreshed every 10 minutes. */
export function useStats(enabled = true) {
  return useQuery({
    queryKey: directKeys.stats,
    queryFn: async (): Promise<StatsReport> => {
      const r = await fetch("/api/direct/stats?days=30", { cache: "no-store" });
      const body = (await r.json().catch(() => ({}))) as StatsReport & { error?: string };
      if (!r.ok) throw new Error(body.error ?? `HTTP ${r.status}`);
      return body;
    },
    enabled,
    staleTime: 5 * 60_000,
    refetchInterval: 10 * 60_000,
    refetchOnWindowFocus: false,
  });
}
