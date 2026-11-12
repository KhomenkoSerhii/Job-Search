// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/hooks/useI18n";
import { apply, effectiveAccent, NEON } from "@/hooks/useTheme";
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
