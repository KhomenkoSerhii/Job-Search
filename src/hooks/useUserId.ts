"use client";

// Анонімний uid для мультикористувацького режиму (фаза 4): живе в
// localStorage браузера, немає автентифікації. SSR-safe: на сервері
// повертає "" (не читає/пише localStorage).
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
