"use client";

import { useCallback, useSyncExternalStore } from "react";

// Same-tab pub/sub: the browser's native `storage` event only fires in
// *other* tabs, so writers in this tab notify local subscribers directly.
const listeners = new Map<string, Set<() => void>>();

function emit(key: string) {
  listeners.get(key)?.forEach((cb) => cb());
}

function subscribe(key: string, cb: () => void) {
  let set = listeners.get(key);
  if (!set) {
    set = new Set();
    listeners.set(key, set);
  }
  set.add(cb);
  return () => set!.delete(cb);
}

function readRaw(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function parse<T>(raw: string | null, fallback: T): T {
  if (raw === null) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

// Typed localStorage-backed state, SSR-safe via useSyncExternalStore: the
// server (and the client's first hydration pass) render `initial`, then
// React swaps in the real stored value — no effect, no hydration mismatch.
export function useLocalStorage<T>(
  key: string,
  initial: T,
): [T, (value: T | ((prev: T) => T)) => void] {
  const getSnapshot = useCallback(() => readRaw(key), [key]);
  const getServerSnapshot = useCallback(() => null, []);
  const sub = useCallback(
    (cb: () => void) => subscribe(key, cb),
    [key],
  );

  const raw = useSyncExternalStore(sub, getSnapshot, getServerSnapshot);
  const value = parse<T>(raw, initial);

  const write = useCallback(
    (next: T | ((prev: T) => T)) => {
      if (typeof window === "undefined") return;
      const prevValue = parse<T>(readRaw(key), initial);
      const resolved =
        typeof next === "function" ? (next as (prev: T) => T)(prevValue) : next;
      try {
        window.localStorage.setItem(key, JSON.stringify(resolved));
      } catch {
        // quota exceeded — not critical
      }
      emit(key);
    },
    [key, initial],
  );

  return [value, write];
}

// Read-once JSON helper for values we don't want reactive state for
// (e.g. one-shot reads inside an event handler).
export function loadJSON<T>(key: string, fallback: T): T {
  return parse<T>(readRaw(key), fallback);
}

export function saveJSON<T>(key: string, value: T): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // quota exceeded — not critical
  }
  emit(key);
}

// Raw (non-JSON) same-tab pub/sub for keys written as plain strings outside
// saveJSON (e.g. the candidate profile — see SettingsModal). Lets a reader
// (OnboardingBanner, B3) react to a write made elsewhere in the same tab
// without polling.
export function subscribeKey(key: string, cb: () => void): () => void {
  return subscribe(key, cb);
}

export function notifyKey(key: string): void {
  emit(key);
}
