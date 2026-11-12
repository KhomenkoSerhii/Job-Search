"use client";

import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { useLocalStorage } from "@/hooks/useLocalStorage";

export type ThemeMode = "auto" | "light" | "dark";

export interface ThemeSettings {
  mode: ThemeMode;
  accent: string;
  /** Schema version: absent/<2 means a pre-Neon record (see migrateTheme). */
  v?: number;
}

const KEY_THEME = "jobSearchBuilder.theme";

export const NEON = "#a3e635";
const INDIGO = "#4338ca";

// accent "" means "theme default": indigo in light, neon in dark.
export const THEME_VERSION = 2;

export const DEFAULT_THEME: ThemeSettings = {
  mode: "auto",
  accent: "",
  v: THEME_VERSION,
};

// One-time migration: before v2 the picker stored the old default indigo
// explicitly, which pinned users out of the Neon dark default. Reset it to
// "theme default" ("") and stamp the version.
export function migrateTheme(stored: ThemeSettings): ThemeSettings {
  if ((stored.v ?? 0) >= THEME_VERSION) return stored;
  const accent = stored.accent?.toLowerCase() === INDIGO ? "" : stored.accent ?? "";
  return { ...stored, accent, v: THEME_VERSION };
}

export const ACCENT_PRESETS: { id: string; label: string; value: string }[] = [
  { id: "indigo", label: "Indigo", value: "#4338ca" },
  { id: "blue", label: "Blue", value: "#2563eb" },
  { id: "green", label: "Green", value: "#16a34a" },
  { id: "orange", label: "Orange", value: "#d97706" },
  { id: "pink", label: "Pink", value: "#db2777" },
  { id: "red", label: "Red", value: "#dc2626" },
  { id: "neon", label: "Neon", value: NEON },
];

export function effectiveAccent(theme: ThemeSettings, resolved: "light" | "dark"): string {
  if (theme.accent) return theme.accent;
  return resolved === "dark" ? NEON : INDIGO;
}

// Simple relative-luminance check (WCAG-ish, no gamma correction) — good
// enough to decide black vs white text on an arbitrary accent color.
function contrastFg(hex: string): string {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!m) return "#fff";
  const [r, g, b] = [m[1], m[2], m[3]].map((h) => parseInt(h, 16));
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? "#0f1117" : "#fff";
}

function hexToRgb(hex: string): [number, number, number] | null {
  const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex);
  if (!m) return null;
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  const d = max - min;
  if (!d) return [0, 0, l];
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}

function hslToHex(h: number, s: number, l: number): string {
  h /= 360;
  const hue2rgb = (p: number, q: number, t: number) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  let r: number, g: number, b: number;
  if (s === 0) {
    r = g = b = l;
  } else {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    r = hue2rgb(p, q, h + 1 / 3);
    g = hue2rgb(p, q, h);
    b = hue2rgb(p, q, h - 1 / 3);
  }
  const to = (n: number) => Math.round(n * 255).toString(16).padStart(2, "0");
  return `#${to(r)}${to(g)}${to(b)}`;
}

// Navigation-tab color (--accent-2) is derived from the chosen accent: a hue
// shift of −70°, so it stays a separate but related color and follows the
// theme. The default indigo thus yields teal (the one seen in the mockup).
export function deriveAccent2(accent: string): string {
  const rgb = hexToRgb(accent);
  if (!rgb) return "#0d9488";
  const [h, s, l] = rgbToHsl(...rgb);
  const h2 = (h - 70 + 360) % 360;
  // Keep saturation noticeable so the tabs stay legible even with a pale accent.
  return hslToHex(h2, Math.min(1, Math.max(s, 0.5)), l);
}

// Accent as *text* colour: on dark it is the accent itself; on light, pale
// accents (e.g. Neon lime) are darkened so they keep readable contrast.
export function accentText(accent: string, resolved: "light" | "dark"): string {
  if (resolved === "dark") return accent;
  const rgb = hexToRgb(accent);
  if (!rgb) return accent;
  const [h, s, l] = rgbToHsl(...rgb);
  const lum = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
  return lum > 0.4 ? hslToHex(h, s, Math.min(l, 0.28)) : accent;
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

export function apply(theme: ThemeSettings): "light" | "dark" {
  const resolved = resolveMode(theme.mode);
  if (typeof document === "undefined") return resolved;
  const root = document.documentElement;
  if (theme.mode === "auto") {
    delete root.dataset.theme;
  } else {
    root.dataset.theme = resolved;
  }
  const accent = effectiveAccent(theme, resolved);
  root.style.setProperty("--accent", accent);
  root.style.setProperty("--accent-fg", contrastFg(accent));
  // Dark + default (Neon) accent: the derived hue shift turns orange and
  // clashes, so use a fixed cyan instead.
  const accent2 = resolved === "dark" && !theme.accent ? "#22d3ee" : deriveAccent2(accent);
  root.style.setProperty("--accent-2", accent2);
  root.style.setProperty("--accent-2-fg", contrastFg(accent2));
  root.style.setProperty("--accent-text", accentText(accent, resolved));
  // Dark gradient runs accent → accent-2 with one shared text colour. If the
  // two ends need different text colours, fall back to a solid accent so the
  // pill label never loses contrast on one end.
  if (resolved === "dark") {
    root.style.setProperty(
      "--accent-grad",
      contrastFg(accent) === contrastFg(accent2)
        ? "linear-gradient(90deg, var(--accent), var(--accent-2))"
        : "var(--accent)",
    );
  } else {
    root.style.removeProperty("--accent-grad");
  }
  return resolved;
}

function subscribeSystemDark(cb: () => void) {
  if (typeof window === "undefined" || !window.matchMedia) return () => {};
  const mq = window.matchMedia("(prefers-color-scheme: dark)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

function getSystemDark() {
  return resolveMode("auto") === "dark";
}

type ThemeSetter = (next: ThemeSettings | ((prev: ThemeSettings) => ThemeSettings)) => void;

export function useTheme(): [
  ThemeSettings,
  ThemeSetter,
  { resolved: "light" | "dark"; toggleMode: () => void },
] {
  const [stored, setTheme] = useLocalStorage<ThemeSettings>(KEY_THEME, DEFAULT_THEME);
  // Render with the migrated value immediately; persist it in an effect.
  const theme = useMemo(() => migrateTheme(stored), [stored]);
  const systemDark = useSyncExternalStore(subscribeSystemDark, getSystemDark, () => false);
  const resolved: "light" | "dark" = theme.mode === "auto" ? (systemDark ? "dark" : "light") : theme.mode;

  useEffect(() => {
    if (theme !== stored) setTheme(theme);
  }, [theme, stored, setTheme]);

  // Re-applies on theme change and on OS scheme change (auto mode).
  useEffect(() => {
    apply(theme);
  }, [theme, systemDark]);

  const update = useCallback<ThemeSetter>(
    (next) => {
      setTheme(next);
    },
    [setTheme],
  );

  const toggleMode = useCallback(() => {
    setTheme((prev) => ({
      ...prev,
      mode: resolveMode(prev.mode) === "dark" ? "light" : "dark",
    }));
  }, [setTheme]);

  return [theme, update, { resolved, toggleMode }];
}
