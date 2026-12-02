"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import type { DirectJob, DirectSnapshot, Lane } from "@/lib/direct/types";

const POLL_MS = 15_000;
const MIN_RELOAD_MS = 60_000;

/** Query keys for the Direct monitor; every Direct query lives under ["direct"]. */
export const directKeys = {
  all: ["direct"] as const,
  snapshot: ["direct", "snapshot"] as const,
  version: ["direct", "version"] as const,
  inbox: ["direct", "inbox"] as const,
  job: (id: string) => ["direct", "job", id] as const,
};

class UnauthorizedError extends Error {}

type Version = { revision: number; workerHeartbeat?: string | null; lastScan?: string | null };

function message(e: unknown): string {
  return String(e instanceof Error ? e.message : e);
}

async function readJson(r: Response): Promise<Record<string, unknown>> {
  try {
    return (await r.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, init);
  if (r.status === 401) throw new UnauthorizedError("Потрібен вхід");
  const d = await readJson(r);
  if (!r.ok) throw new Error(String(d.error ?? r.status));
  return d as T;
}

const visibleError = (e: Error | null) => (e && !(e instanceof UnauthorizedError) ? message(e) : "");

/**
 * Snapshot of the Direct monitor (TanStack Query). The snapshot is fetched
 * once and shared by every tab that uses this hook; a cheap version poll every
 * 15 s merges heartbeat/last-scan and reloads the snapshot when the server
 * revision changes, at most once per 60 s. A 401 anywhere locks the UI and
 * stops polling until login.
 */
export function useDirectData() {
  const queryClient = useQueryClient();
  const [locked, setLocked] = useState(false);
  const [localError, setLocalError] = useState("");

  // Every request goes through here so a 401 locks the UI wherever it happens.
  const call = useCallback(async <T,>(url: string, init?: RequestInit) => {
    try {
      return await request<T>(url, init);
    } catch (e) {
      if (e instanceof UnauthorizedError) setLocked(true);
      throw e;
    }
  }, []);

  const fetchSnapshot = useCallback(
    () => call<DirectSnapshot>("/api/direct", { cache: "no-store", signal: AbortSignal.timeout(15000) }),
    [call],
  );

  const snapshot = useQuery({
    queryKey: directKeys.snapshot,
    queryFn: fetchSnapshot,
    enabled: !locked,
    // Freshness comes from the version poll below, not from refetch-on-mount.
    staleTime: Infinity,
    refetchOnWindowFocus: false,
  });

  const version = useQuery({
    queryKey: directKeys.version,
    queryFn: () =>
      call<Version>("/api/direct?action=version", { cache: "no-store", signal: AbortSignal.timeout(15000) }),
    enabled: !locked && snapshot.isSuccess,
    // Seeded from the snapshot so the first poll happens one interval later.
    initialData: () =>
      snapshot.data && {
        revision: snapshot.data.revision,
        workerHeartbeat: snapshot.data.workerHeartbeat,
        lastScan: snapshot.data.lastScan,
      },
    initialDataUpdatedAt: () => snapshot.dataUpdatedAt,
    staleTime: POLL_MS,
    refetchInterval: POLL_MS,
    // Hidden tabs don't poll (same as before).
    refetchIntervalInBackground: false,
  });

  // A new revision reloads the snapshot, but not more often than once a minute.
  const snapshotRevision = snapshot.data?.revision;
  const snapshotAt = snapshot.dataUpdatedAt;
  useEffect(() => {
    if (!version.data || snapshotRevision === undefined || version.data.revision === snapshotRevision) return;
    if (Date.now() - snapshotAt < MIN_RELOAD_MS) return;
    void queryClient.invalidateQueries({ queryKey: directKeys.snapshot });
  }, [queryClient, version.data, version.dataUpdatedAt, snapshotRevision, snapshotAt]);

  // Heartbeat and last scan don't bump the revision, so the newer of the two
  // queries wins for them without reloading the snapshot.
  const data = useMemo(() => {
    const s = snapshot.data;
    if (!s) return null;
    const v = version.data;
    if (!v || version.dataUpdatedAt < snapshot.dataUpdatedAt) return s;
    const workerHeartbeat = v.workerHeartbeat ?? null;
    const lastScan = v.lastScan ?? null;
    return s.workerHeartbeat === workerHeartbeat && s.lastScan === lastScan ? s : { ...s, workerHeartbeat, lastScan };
  }, [snapshot.data, snapshot.dataUpdatedAt, version.data, version.dataUpdatedAt]);

  const mutation = useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      call<Record<string, unknown>>("/api/direct", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      }),
    // Awaited by mutateAsync, so `busy` stays on until the fresh snapshot is in.
    onSuccess: () => queryClient.refetchQueries({ queryKey: directKeys.snapshot }),
  });
  const { mutateAsync } = mutation;

  const action = useCallback(
    async (body: Record<string, unknown>) => {
      setLocalError("");
      try {
        return await mutateAsync(body);
      } catch (e) {
        if (!(e instanceof UnauthorizedError)) setLocalError(message(e));
        return undefined;
      }
    },
    [mutateAsync],
  );

  const reload = useCallback(async () => {
    await queryClient.refetchQueries({ queryKey: directKeys.snapshot });
  }, [queryClient]);

  const login = useCallback(
    async (secret: string) => {
      try {
        const r = await fetch("/api/direct/login", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ secret }),
        });
        if (!r.ok) {
          const d = await readJson(r);
          setLocalError(String(d.error ?? r.status));
          return false;
        }
        setLocalError("");
        setLocked(false);
        // Fetched directly: the query stays disabled until `locked` re-renders.
        await queryClient.fetchQuery({ queryKey: directKeys.snapshot, queryFn: fetchSnapshot, staleTime: 0 });
        return true;
      } catch (e) {
        setLocalError(message(e));
        return false;
      }
    },
    [queryClient, fetchSnapshot],
  );

  const logout = useCallback(async () => {
    try {
      await fetch("/api/direct/login", { method: "DELETE" });
    } catch {
      // The cookie is cleared server-side on a best-effort basis; the UI locks either way.
    }
    setLocked(true);
    queryClient.removeQueries({ queryKey: directKeys.all });
  }, [queryClient]);

  const loadJob = useCallback(
    (id: string) =>
      queryClient.fetchQuery({
        queryKey: directKeys.job(id),
        queryFn: () => call<DirectJob>(`/api/direct?action=job&id=${encodeURIComponent(id)}`, { cache: "no-store" }),
        staleTime: Infinity,
      }),
    [queryClient, call],
  );

  const error = localError || visibleError(snapshot.error) || visibleError(version.error);

  return { data, error, busy: mutation.isPending, needsLogin: locked, reload, action, login, logout, loadJob };
}

/** While a full scan runs, nudges the server to tick the given lanes every 15 s (only visible tabs, only running lanes). */
export function useScanPump(lanes: Lane[]) {
  const key = lanes.join(",");
  useEffect(() => {
    if (!key) return;
    const running = key.split(",") as Lane[];
    const id = setInterval(() => {
      if (document.hidden) return;
      for (const lane of running) {
        void fetch("/api/direct/tick", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ lane }),
        }).catch(() => {});
      }
    }, 15000);
    return () => clearInterval(id);
  }, [key]);
}
