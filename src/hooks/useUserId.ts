"use client";

// Anonymous uid for multi-user mode (phase 4): lives in the browser's
// localStorage, no authentication. SSR-safe: on the server it returns ""
// (does not read/write localStorage).
const UID_KEY = "jobSearchBuilder.uid";

export function getUserId(): string {
  if (typeof window === "undefined") return "";
  try {
    const existing = window.localStorage.getItem(UID_KEY);
    if (existing) return existing;
    const uid = crypto.randomUUID();
    window.localStorage.setItem(UID_KEY, uid);
    return uid;
  } catch {
    return "";
  }
}
