"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import uk from "@/lib/i18n/uk";
import en from "@/lib/i18n/en";

export type Lang = "uk" | "en";

const DICTS: Record<Lang, Record<string, string>> = { uk, en };

const KEY_LANG = "jobSearchBuilder.lang";

function detectLang(): Lang {
  if (typeof navigator === "undefined") return "uk";
  const nav = navigator.language || "";
  return nav.startsWith("uk") || nav.startsWith("ru") ? "uk" : "en";
}

// ---- external language store ----
// The active language lives outside React so useSyncExternalStore can read it
// during render. Previously this was useState + an effect that called setLang on
// mount, which triggers a cascading render (and trips react-hooks
// /set-state-in-effect). Same approach as useLocalStorage in this codebase.

const listeners = new Set<() => void>();

// Cached so getSnapshot is cheap and returns a stable value between writes;
// invalidated by setLang, which is the only thing that can change it.
let cached: Lang | null = null;

function readStoredLang(): Lang | null {
  try {
    const raw = window.localStorage.getItem(KEY_LANG);
    if (raw === "uk" || raw === "en") return raw;
    // older builds wrote the value JSON-encoded
    if (raw) {
      const parsed = JSON.parse(raw) as unknown;
      if (parsed === "uk" || parsed === "en") return parsed;
    }
  } catch {
    // unreadable storage — fall back to the browser locale
  }
  return null;
}

function subscribe(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

function getSnapshot(): Lang {
  if (cached === null) cached = readStoredLang() ?? detectLang();
  return cached;
}

// The server (and the client's first hydration pass) always render Ukrainian:
// neither localStorage nor navigator.language exists server-side, so there is
// nothing better to render. React re-reads getSnapshot after hydration.
function getServerSnapshot(): Lang {
  return "uk";
}

function writeLang(next: Lang): void {
  cached = next;
  try {
    window.localStorage.setItem(KEY_LANG, next);
  } catch {
    // quota exceeded or storage blocked — the in-memory value still applies
  }
  listeners.forEach((cb) => cb());
}

function interpolate(template: string, vars?: Record<string, string | number>): string {
  if (!vars) return template;
  return template.replace(/\{(\w+)\}/g, (match, key) =>
    Object.prototype.hasOwnProperty.call(vars, key) ? String(vars[key]) : match,
  );
}

interface I18nContextValue {
  lang: Lang;
  setLang: (lang: Lang) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
}

const I18nContext = createContext<I18nContextValue | null>(null);

export function I18nProvider({ children }: { children: ReactNode }) {
  const lang = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => {
      const dict = DICTS[lang];
      const value = dict[key] ?? uk[key] ?? key;
      return interpolate(value, vars);
    },
    [lang],
  );

  const value = useMemo(() => ({ lang, setLang: writeLang, t }), [lang, t]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used within I18nProvider");
  return ctx;
}
