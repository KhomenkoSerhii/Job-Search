// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClientProvider, notifyManager } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/hooks/useI18n";
import { MotionProvider } from "@/components/layout/MotionProvider";
import { makeQueryClient } from "@/components/QueryProvider";
import FeedTab from "../FeedTab";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
notifyManager.setScheduler((cb) => cb());

let container: HTMLDivElement;
let root: Root;
let resolveFetch: (r: Response) => void;

beforeEach(async () => {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  });
  vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>((res) => { resolveFetch = res; })));
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(
      <QueryClientProvider client={makeQueryClient()}>
        <I18nProvider><MotionProvider><FeedTab /></MotionProvider></I18nProvider>
      </QueryClientProvider>,
    );
  });
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

describe("FeedTab loading skeletons", () => {
  it("shows 5 card skeletons and an sr-only status until the first page resolves", async () => {
    expect(container.querySelectorAll(".react-loading-skeleton").length).toBeGreaterThan(0);
    expect(container.querySelector('[role="status"]')?.textContent).toContain("Завантаження");
    await act(async () => {
      resolveFetch(new Response(JSON.stringify({ total: 0, nextCursor: null, jobs: [] }), { status: 200 }));
    });
    expect(container.querySelectorAll(".react-loading-skeleton").length).toBe(0);
    expect(container.textContent).toContain("знайдено 0");
  });
});
