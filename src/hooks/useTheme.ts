"use client";

import { useCallback, useEffect } from "react";
import { useLocalStorage } from "@/hooks/useLocalStorage";

export type ThemeMode = "auto" | "light" | "dark";

export interface ThemeSettings {
  mode: ThemeMode;
  accent: string;
}

const KEY_THEME = "jobSearchBuilder.theme";

export const DEFAULT_THEME: ThemeSettings = {
  mode: "auto",
  accent: "#4338ca",
};

export const ACCENT_PRESETS: { id: string; label: string; value: string }[] = [
  { id: "indigo", label: "Indigo", value: "#4338ca" },
  { id: "blue", label: "Blue", value: "#2563eb" },
  { id: "green", label: "Green", value: "#16a34a" },
  { id: "orange", label: "Orange", value: "#d97706" },
  { id: "pink", label: "Pink", value: "#db2777" },
  { id: "red", label: "Red", value: "#dc2626" },
];

// Simple relative-luminance check (WCAG-ish, no gamma correction) — good
// enough to decide black vs white text on an arbitrary accent color.
function contrastFg(hex: string): string {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!m) return "#fff";
  const [r, g, b] = [m[1], m[2], m[3]].map((h) => parseInt(h, 16));
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? "#0f1117" : "#fff";
}

function resolveMode(mode: ThemeMode): "light" | "dark" {
  if (mode === "auto") {
    if (typeof window === "undefined" || !window.matchMedia) return "light";
    return window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }
  return mode;
}

function apply(theme: ThemeSettings) {
  if (typeof document === "undefined") return;
  const root = document.documentElement;
  if (theme.mode === "auto") {
    delete root.dataset.theme;
  } else {
    root.dataset.theme = resolveMode(theme.mode);
  }
  root.style.setProperty("--accent", theme.accent);
  root.style.setProperty("--accent-fg", contrastFg(theme.accent));
}

export function useTheme(): [ThemeSettings, (next: ThemeSettings | ((prev: ThemeSettings) => ThemeSettings)) => void] {
  const [theme, setTheme] = useLocalStorage<ThemeSettings>(KEY_THEME, DEFAULT_THEME);

  useEffect(() => {
    apply(theme);
  }, [theme]);

  // Auto mode should also react live to OS-level scheme changes.
  useEffect(() => {
    if (theme.mode !== "auto" || typeof window === "undefined" || !window.matchMedia) {
      return;
    }
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => apply(theme);
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, [theme]);

  const update = useCallback(
    (next: ThemeSettings | ((prev: ThemeSettings) => ThemeSettings)) => {
      setTheme(next);
    },
    [setTheme],
  );

  return [theme, update];
}
