"use client";

import { useInfiniteQuery } from "@tanstack/react-query";
import { inboxSearchParams, type InboxFilter, type InboxPage } from "@/lib/direct/inbox";
import { directKeys } from "./useDirectData";

/** Infinite Inbox pages for a filter. Login is handled by useDirectData, which shares the owner cookie. */
export function useInbox(filter: InboxFilter) {
  return useInfiniteQuery({
    queryKey: [...directKeys.inbox, filter],
    queryFn: async ({ pageParam }): Promise<InboxPage> => {
      const r = await fetch(`/api/direct/inbox?${inboxSearchParams(filter, pageParam)}`, { cache: "no-store" });
      const body = (await r.json().catch(() => ({}))) as InboxPage & { error?: string };
      if (!r.ok) throw new Error(body.error ?? `HTTP ${r.status}`);
      return body;
    },
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
}
