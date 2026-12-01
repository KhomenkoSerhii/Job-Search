// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClientProvider, notifyManager } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/hooks/useI18n";
import { MotionProvider } from "@/components/layout/MotionProvider";
import { makeQueryClient } from "@/components/QueryProvider";
import ApplyTab from "../ApplyTab";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
notifyManager.setScheduler((cb) => cb());

const job = (id: string, company: string) => ({ id, company, title: "Dev", applyUrl: "https://x.example" });
const app = (id: string, jobId: string, status: string) => ({
  id, jobId, dispatch: false, status, createdAt: "2026-12-01T10:00:00Z", updatedAt: "2026-12-01T10:00:00Z", message: "m", answers: {},
});
const snapshot = {
  revision: 1, totalCatalog: 2, lastScan: null, workerHeartbeat: null, sources: [], ticks: [],
  jobs: [job("j1", "Acme"), job("j2", "Beta")],
  applications: [app("a1", "j1", "ready"), app("a2", "j2", "processing")],
  settings: { monitoring: true, autoApply: false, intervalMinutes: 30, dailyLimit: 10 },
  candidate: { name: "", email: "", phone: "", linkedin: "", github: "", location: "", resumeName: "" },
  lanes: { main: null, startups: null }, progress: { main: null, startups: null }, startupsRefresh: null,
};

let container: HTMLDivElement;
let root: Root;
let fetchMock: ReturnType<typeof vi.fn>;

async function mount() {
  fetchMock = vi.fn(async (_url: string, init?: RequestInit) =>
    new Response(JSON.stringify(init?.method === "POST" ? { ok: true } : snapshot), { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  await act(async () => {
    root.render(
      <QueryClientProvider client={makeQueryClient()}>
        <I18nProvider><MotionProvider><ApplyTab /></MotionProvider></I18nProvider>
      </QueryClientProvider>,
    );
  });
}

beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  });
  vi.stubGlobal("matchMedia", () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("ResizeObserver", class { observe() {} unobserve() {} disconnect() {} });
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

const del = () => [...container.querySelectorAll("button")].filter((b) => b.textContent?.includes("Видалити"));
const posts = () => fetchMock.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === "POST");

describe("ApplyTab delete", () => {
  it("offers delete only on non-processing applications", async () => {
    await mount();
    expect(del().length).toBe(1);
    expect(del()[0].getAttribute("aria-label")).toBe("Видалити заявку Acme · Dev");
  });

  it("posts delete_application after confirm", async () => {
    await mount();
    vi.stubGlobal("confirm", vi.fn(() => true));
    await act(async () => { del()[0].click(); });
    expect(posts().length).toBe(1);
    expect(JSON.parse((posts()[0][1] as RequestInit).body as string)).toEqual({ action: "delete_application", id: "a1" });
  });

  it("does nothing when the confirm is cancelled", async () => {
    await mount();
    vi.stubGlobal("confirm", vi.fn(() => false));
    await act(async () => { del()[0].click(); });
    expect(posts().length).toBe(0);
  });
});
