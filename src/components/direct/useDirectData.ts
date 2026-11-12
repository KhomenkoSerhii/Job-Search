"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DirectJob, DirectSnapshot, Lane } from "@/lib/direct/types";

const POLL_MS = 15_000;
const MIN_RELOAD_MS = 60_000;

class UnauthorizedError extends Error {}

function message(e: unknown): string {
  return String(e instanceof Error ? e.message : e);
}

/** Keeps the previous jobs/applications arrays when the new ones are JSON-equal, so memoised children skip re-rendering. */
function merge(previous: DirectSnapshot | null, next: DirectSnapshot): DirectSnapshot {
  if (!previous) return next;
  return {
    ...next,
    jobs: JSON.stringify(previous.jobs) === JSON.stringify(next.jobs) ? previous.jobs : next.jobs,
    applications: JSON.stringify(previous.applications) === JSON.stringify(next.applications) ? previous.applications : next.applications,
  };
}

async function readJson(r: Response): Promise<Record<string, unknown>> {
  try {
    return (await r.json()) as Record<string, unknown>;
  } catch {
    return {};
  }
}

/** Snapshot of the Direct monitor, refreshed when the server revision changes. */
export function useDirectData() {
  const [data, setData] = useState<DirectSnapshot | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [needsLogin, setNeedsLogin] = useState(false);
  const requestId = useRef(0);
  const revision = useRef<number | null>(null);
  const loadedAt = useRef(0);
  const locked = useRef(false);
  const jobCache = useRef(new Map<string, DirectJob>());

  const lock = useCallback(() => {
    locked.current = true;
    setNeedsLogin(true);
  }, []);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    try {
      const r = await fetch("/api/direct", { cache: "no-store", signal: AbortSignal.timeout(15000) });
      if (r.status === 401) throw new UnauthorizedError();
      const d = await readJson(r);
      if (!r.ok) throw new Error(String(d.error ?? r.status));
      if (id !== requestId.current) return;
      const snapshot = d as unknown as DirectSnapshot;
      revision.current = snapshot.revision;
      loadedAt.current = Date.now();
      setData((previous) => merge(previous, snapshot));
      setError("");
    } catch (e) {
      if (e instanceof UnauthorizedError) lock();
      else setError(message(e));
    }
  }, [lock]);

  const poll = useCallback(async () => {
    if (locked.current || document.hidden) return;
    try {
      const r = await fetch("/api/direct?action=version", { cache: "no-store", signal: AbortSignal.timeout(15000) });
      if (r.status === 401) throw new UnauthorizedError();
      const d = await readJson(r);
      if (!r.ok) throw new Error(String(d.error ?? r.status));
      // Heartbeat and last scan do not bump the revision, so merge them without reloading the snapshot.
      const workerHeartbeat = (d.workerHeartbeat as string | null | undefined) ?? null;
      const lastScan = (d.lastScan as string | null | undefined) ?? null;
      setData((previous) =>
        previous && (previous.workerHeartbeat !== workerHeartbeat || previous.lastScan !== lastScan)
          ? { ...previous, workerHeartbeat, lastScan }
          : previous,
      );
      if (d.revision !== revision.current && Date.now() - loadedAt.current >= MIN_RELOAD_MS) await load();
    } catch (e) {
      if (e instanceof UnauthorizedError) lock();
      else setError(message(e));
    }
  }, [load, lock]);

  useEffect(() => {
    const initial = setTimeout(() => void load(), 0);
    const id = setInterval(() => void poll(), POLL_MS);
    return () => {
      clearTimeout(initial);
      clearInterval(id);
    };
  }, [load, poll]);

  const action = useCallback(async (body: Record<string, unknown>) => {
    setBusy(true);
    setError("");
    try {
      const r = await fetch("/api/direct", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      if (r.status === 401) throw new UnauthorizedError();
      const d = await readJson(r);
      if (!r.ok) throw new Error(String(d.error ?? r.status));
      await load();
      return d;
    } catch (e) {
      if (e instanceof UnauthorizedError) lock();
      else setError(message(e));
      return undefined;
    } finally {
      setBusy(false);
    }
  }, [load, lock]);

  const login = useCallback(async (secret: string) => {
    try {
      const r = await fetch("/api/direct/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ secret }) });
      if (!r.ok) {
        const d = await readJson(r);
        setError(String(d.error ?? r.status));
        return false;
      }
      locked.current = false;
      setNeedsLogin(false);
      setError("");
      await load();
      return true;
    } catch (e) {
      setError(message(e));
      return false;
    }
  }, [load]);

  const logout = useCallback(async () => {
    try {
      await fetch("/api/direct/login", { method: "DELETE" });
    } catch {
      // The cookie is cleared server-side on a best-effort basis; the UI locks either way.
    }
    jobCache.current.clear();
    revision.current = null;
    setData(null);
    lock();
  }, [lock]);

  const loadJob = useCallback(async (id: string) => {
    const cached = jobCache.current.get(id);
    if (cached) return cached;
    const r = await fetch(`/api/direct?action=job&id=${encodeURIComponent(id)}`, { cache: "no-store" });
    if (r.status === 401) {
      lock();
      throw new UnauthorizedError("Потрібен вхід");
    }
    const d = await readJson(r);
    if (!r.ok) throw new Error(String(d.error ?? r.status));
    const job = d as unknown as DirectJob;
    jobCache.current.set(id, job);
    return job;
  }, [lock]);

  return { data, error, busy, needsLogin, reload: load, action, login, logout, loadJob };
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
