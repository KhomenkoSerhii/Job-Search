// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClientProvider, notifyManager } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { I18nProvider } from "@/hooks/useI18n";
import { MotionProvider } from "@/components/layout/MotionProvider";
import { makeQueryClient } from "@/components/QueryProvider";
import { notifyKey } from "@/hooks/useLocalStorage";
import FeedTab from "../FeedTab";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
notifyManager.setScheduler((cb) => cb());

const page = (titles: string[]) => ({
  total: titles.length,
  nextCursor: null,
  jobs: titles.map((title, i) => ({
    id: `j${i}`, sourceId: "s", company: "Acme", title, url: `https://acme.example/${i}`, applyUrl: "", locations: ["Remote"],
    published: "2026-10-26", postedAt: "2026-10-26T00:00:00+00:00", firstSeen: "2026-12-01T10:00:00.000Z", role: "backend", seniority: "senior", regions: ["europe"],
    openToUa: true, salary: { min: 5000, max: null, currency: "USD", period: "month" }, stack: ["Golang"], flags: [],
  })),
});

let container: HTMLDivElement;
let root: Root;
let fetchMock: ReturnType<typeof vi.fn>;
const feedUrls = () => fetchMock.mock.calls.map(([u]) => String(u)).filter((u) => u.startsWith("/api/direct/feed"));

beforeEach(async () => {
  // Node 25 ships a global localStorage that shadows jsdom's and has no clear(); use an in-memory one.
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  });
  fetchMock = vi.fn(async () => new Response(JSON.stringify(page(["Senior Backend Engineer"])), { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  // jsdom lacks these; SidebarLayout needs them.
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

describe("FeedTab", () => {
  it("toggles a job on the Board: adds it as starred, shows it pressed, removes it on a second click", async () => {
    const button = () => [...container.querySelectorAll("button")].find((b) => /У Борд/.test(b.textContent ?? ""))!;
    const board = () => JSON.parse(localStorage.getItem("jobSearchBuilder.status.v1") ?? "{}");
    await act(async () => { button().click(); });
    expect(board()["https://acme.example/0"]).toMatchObject({ status: "star", title: "Senior Backend Engineer", company: "Acme" });
    expect(button().getAttribute("aria-pressed")).toBe("true");
    expect(button().textContent).toContain("У Борді");
    await act(async () => { button().click(); });
    expect(board()["https://acme.example/0"]).toBeUndefined();
    expect(button().getAttribute("aria-pressed")).toBe("false");
  });

  it("asks before removing a job that has moved on the Board", async () => {
    localStorage.setItem("jobSearchBuilder.status.v1", JSON.stringify({ "https://acme.example/0": { status: "interview", ts: 1 } }));
    await act(async () => { notifyKey("jobSearchBuilder.status.v1"); });
    const confirm = vi.fn(() => false);
    vi.stubGlobal("confirm", confirm);
    const button = [...container.querySelectorAll("button")].find((b) => /У Борд/.test(b.textContent ?? ""))!;
    await act(async () => { button.click(); });
    expect(confirm).toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem("jobSearchBuilder.status.v1")!)["https://acme.example/0"].status).toBe("interview");
  });

  it("loads the first page with the default Ukraine/Europe filter and renders cards", () => {
    expect(feedUrls()[0]).toContain("openToUa=1");
    expect(container.textContent).toContain("Senior Backend Engineer");
    expect(container.textContent).toContain("знайдено 1");
  });

  it("shows the publish date and falls back to the found date", async () => {
    expect(container.textContent).toContain("Опубліковано 26.10.2026");
    const undated = page(["A"]);
    (undated.jobs[0] as { postedAt: string | null }).postedAt = null;
    fetchMock.mockImplementation(async () => new Response(JSON.stringify(undated), { status: 200 }));
    const chip = [...container.querySelectorAll("button")].find((b) => b.textContent === "Backend")!;
    await act(async () => { chip.click(); });
    expect(container.textContent).toContain("Знайдено 01.12.2026");
  });

  it("sorts by publish date by default, also for filters saved before sorting existed, and refetches on change", async () => {
    expect(feedUrls()[0]).toContain("sort=posted");
    localStorage.setItem("jobSearchBuilder.feed.filter.v1", JSON.stringify({ q: "", roles: ["backend"], seniority: [], openToUa: true, salary: false, stack: [] }));
    await act(async () => { notifyKey("jobSearchBuilder.feed.filter.v1"); });
    expect(feedUrls().at(-1)).toMatch(/role=backend.*sort=posted/);
    const chip = [...container.querySelectorAll("button")].find((b) => b.textContent === "Нещодавно знайдені")!;
    await act(async () => { chip.click(); });
    expect(feedUrls().at(-1)).toContain("sort=found");
    expect(chip.getAttribute("aria-pressed")).toBe("true");
  });

  it("refetches with the chosen role", async () => {
    const chip = [...container.querySelectorAll("button")].find((b) => b.textContent === "Fullstack")!;
    await act(async () => { chip.click(); });
    expect(feedUrls().at(-1)).toContain("role=fullstack");
  });

  it("shows the login form on 401", async () => {
    fetchMock.mockImplementation(async () => new Response(JSON.stringify({ error: "Потрібен вхід" }), { status: 401 }));
    const salary = [...container.querySelectorAll("label")].find((l) => l.textContent?.includes("Лише з зарплатою"))!;
    await act(async () => { (salary.querySelector("input") as HTMLInputElement).click(); });
    expect(container.querySelector('input[type="password"]')).not.toBeNull();
  });

  it("does not auto-retry the next page after an error", async () => {
    vi.stubGlobal("IntersectionObserver", class {
      constructor(private cb: (e: { isIntersecting: boolean }[]) => void) {}
      observe() { this.cb([{ isIntersecting: true }]); }
      disconnect() {}
    });
    fetchMock.mockImplementation(async (u: unknown) =>
      String(u).includes("cursor=c1")
        ? new Response(JSON.stringify({ error: "boom" }), { status: 500 })
        : new Response(JSON.stringify({ ...page(["A"]), nextCursor: "c1" }), { status: 200 }),
    );
    const salary = [...container.querySelectorAll("label")].find((l) => l.textContent?.includes("Лише з зарплатою"))!;
    await act(async () => { (salary.querySelector("input") as HTMLInputElement).click(); });
    for (let i = 0; i < 5; i++) await act(async () => { await new Promise((r) => setTimeout(r, 10)); });
    expect(feedUrls().filter((u) => u.includes("cursor=c1")).length).toBe(1);
  });
});
