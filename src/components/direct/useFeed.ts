"use client";

import { useCallback, useState } from "react";
import { useInfiniteQuery, useQueryClient } from "@tanstack/react-query";
import { feedSearchParams, type FeedFilter, type FeedPage } from "@/lib/direct/feed";
import { directKeys } from "./useDirectData";

class FeedUnauthorized extends Error {}

/** Infinite Feed pages for a filter; a 401 switches the tab to the login form. */
export function useFeed(filter: FeedFilter) {
  const queryClient = useQueryClient();
  const [needsLogin, setNeedsLogin] = useState(false);
  const [loginError, setLoginError] = useState("");

  const query = useInfiniteQuery({
    queryKey: [...directKeys.all, "feed", filter],
    queryFn: async ({ pageParam }): Promise<FeedPage> => {
      const r = await fetch(`/api/direct/feed?${feedSearchParams(filter, pageParam)}`, { cache: "no-store" });
      if (r.status === 401) {
        // Drain the body so the request completes; an unread response keeps the page from going network-idle.
        await r.text().catch(() => "");
        setNeedsLogin(true);
        throw new FeedUnauthorized("Потрібен вхід");
      }
      const body = (await r.json().catch(() => ({}))) as FeedPage & { error?: string };
      if (!r.ok) throw new Error(body.error ?? `HTTP ${r.status}`);
      return body;
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled: !needsLogin,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });

  const login = useCallback(
    async (secret: string) => {
      const r = await fetch("/api/direct/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ secret }) });
      if (!r.ok) {
        const d = (await r.json().catch(() => ({}))) as { error?: string };
        setLoginError(d.error ?? `HTTP ${r.status}`);
        return false;
      }
      setLoginError("");
      setNeedsLogin(false);
      await queryClient.invalidateQueries({ queryKey: directKeys.all });
      return true;
    },
    [queryClient],
  );

  const error = query.error && !(query.error instanceof FeedUnauthorized) ? query.error.message : "";
  return { query, needsLogin, login, loginError, error };
}
