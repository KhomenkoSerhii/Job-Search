"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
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

// SSR-safe: render "uk" on the server and on first client render, then in an
// effect check navigator.language / localStorage and swap in the real lang.
// This avoids a hydration mismatch while still respecting the browser locale
// and any previously saved preference.
export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>("uk");

  useEffect(() => {
    let stored: Lang | null = null;
    try {
      const raw = window.localStorage.getItem(KEY_LANG);
      if (raw === "uk" || raw === "en") stored = raw;
      else if (raw) stored = (JSON.parse(raw) as Lang);
    } catch {
      // ignore
    }
    setLangState(stored ?? detectLang());
  }, []);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(KEY_LANG, next);
    } catch {
      // quota exceeded — not critical
    }
  }, []);

  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => {
      const dict = DICTS[lang];
      const value = dict[key] ?? uk[key] ?? key;
      return interpolate(value, vars);
    },
    [lang],
  );

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used within I18nProvider");
  return ctx;
}
