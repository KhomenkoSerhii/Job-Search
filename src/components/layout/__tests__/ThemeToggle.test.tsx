// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/hooks/useI18n";
import { accentText, apply, effectiveAccent, migrateTheme, NEON } from "@/hooks/useTheme";
import { MotionProvider } from "../MotionProvider";
import { ThemeToggle } from "../ThemeToggle";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(async () => {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    onchange: null,
    dispatchEvent: () => false,
  }));
  const store = new Map<string, string>([
    ["jobSearchBuilder.theme", JSON.stringify({ mode: "light", accent: "" })],
  ]);
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      createElement(I18nProvider, null, createElement(MotionProvider, null, createElement(ThemeToggle))),
    );
  });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  delete document.documentElement.dataset.theme;
  vi.unstubAllGlobals();
});

describe("ThemeToggle", () => {
  it("flips light <-> dark and updates aria-label", async () => {
    const btn = () => container.querySelector("button")!;
    expect(document.documentElement.dataset.theme).toBe("light");
    const labelLight = btn().getAttribute("aria-label");
    await act(async () => btn().click());
    expect(document.documentElement.dataset.theme).toBe("dark");
    const labelDark = btn().getAttribute("aria-label");
    expect(labelDark).not.toBe(labelLight);
    await act(async () => btn().click());
    expect(document.documentElement.dataset.theme).toBe("light");
    expect(btn().getAttribute("aria-label")).toBe(labelLight);
  });
});

describe("effectiveAccent", () => {
  it("resolves the empty accent per theme", () => {
    expect(effectiveAccent({ mode: "auto", accent: "" }, "light")).toBe("#4338ca");
    expect(effectiveAccent({ mode: "auto", accent: "" }, "dark")).toBe(NEON);
    expect(NEON).toBe("#a3e635");
  });
  it("keeps an explicit accent in both themes", () => {
    expect(effectiveAccent({ mode: "auto", accent: "#db2777" }, "light")).toBe("#db2777");
    expect(effectiveAccent({ mode: "auto", accent: "#db2777" }, "dark")).toBe("#db2777");
  });
});

describe("apply --accent-2", () => {
  const acc2 = () => document.documentElement.style.getPropertyValue("--accent-2");
  it("uses cyan for dark mode with the default accent", () => {
    apply({ mode: "dark", accent: "" });
    expect(acc2()).toBe("#22d3ee");
  });
  it("derives from the accent in light mode or with an explicit accent", () => {
    apply({ mode: "light", accent: "" });
    expect(acc2()).not.toBe("#22d3ee");
    apply({ mode: "dark", accent: "#db2777" });
    expect(acc2()).not.toBe("#22d3ee");
  });
});

describe("migrateTheme", () => {
  it("resets the legacy explicit indigo to the theme default and stamps v2", () => {
    expect(migrateTheme({ mode: "dark", accent: "#4338ca" })).toEqual({ mode: "dark", accent: "", v: 2 });
  });
  it("keeps custom accents, only stamping the version", () => {
    expect(migrateTheme({ mode: "light", accent: "#db2777" })).toEqual({ mode: "light", accent: "#db2777", v: 2 });
  });
  it("leaves v2 records untouched (explicit indigo is a real choice)", () => {
    const t = { mode: "dark" as const, accent: "#4338ca", v: 2 };
    expect(migrateTheme(t)).toBe(t);
  });
});

describe("apply gradient and accent-text", () => {
  const css = (n: string) => document.documentElement.style.getPropertyValue(n);
  it("dark default: gradient ends in accent-2, text is neon", () => {
    apply({ mode: "dark", accent: "" });
    expect(css("--accent-grad")).toContain("var(--accent-2)");
    expect(css("--accent-2")).toBe("#22d3ee");
    expect(css("--accent-text")).toBe(NEON);
  });
  it("dark custom accent with mismatched foregrounds falls back to solid accent", () => {
    apply({ mode: "dark", accent: "#4338ca" });
    expect(css("--accent-grad")).toBe("var(--accent)");
  });
  it("light: gradient left to CSS, neon text is darkened", () => {
    apply({ mode: "light", accent: NEON });
    expect(css("--accent-grad")).toBe("");
    expect(accentText(NEON, "light")).not.toBe(NEON);
    expect(css("--accent-text")).toBe(accentText(NEON, "light"));
  });
});
