// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClientProvider, notifyManager } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { goToLogin } from "@/lib/go-to-login";

vi.mock("@/lib/go-to-login", () => ({ goToLogin: vi.fn() }));
import { I18nProvider } from "@/hooks/useI18n";
import { MotionProvider } from "@/components/layout/MotionProvider";
import { makeQueryClient } from "@/components/QueryProvider";
import { demoSnapshot } from "@/lib/demo/data";
import { DemoModeProvider } from "@/components/demo/DemoMode";
import { statsReport } from "../../../../e2e/fixtures/stats";
import MonitorTab from "../MonitorTab";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
notifyManager.setScheduler((cb) => cb());

const snapshot = {
  revision: 1, jobs: [], applications: [], ticks: [], totalCatalog: 10, lastScan: null, workerHeartbeat: null,
  sources: [{ id: "s1", name: "Acme", url: "https://acme.example", enabled: true, status: "ok", known: {}, count: 3, baseline: true }],
  settings: { monitoring: true, autoApply: false, intervalMinutes: 30, dailyLimit: 10 },
  candidate: { name: "", email: "", phone: "", linkedin: "", github: "", location: "", resumeName: "" },
  lanes: { main: null, startups: null }, progress: { main: null, startups: null }, startupsRefresh: null,
};

let container: HTMLDivElement;
let root: Root;

async function mount(status: number, body: unknown = snapshot, demo = false) {
  vi.stubGlobal("fetch", vi.fn(async (url: unknown) => {
    if (String(url).startsWith("/api/direct/stats")) return new Response(JSON.stringify(statsReport()), { status: 200 });
    return new Response(JSON.stringify(status === 200 ? body : { error: "no" }), { status });
  }));
  await act(async () => {
    root.render(
      <QueryClientProvider client={makeQueryClient()}>
        <DemoModeProvider demo={demo}><I18nProvider><MotionProvider><MonitorTab /></MotionProvider></I18nProvider></DemoModeProvider>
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

const buttons = () => [...container.querySelectorAll("button")].map((b) => b.textContent?.trim() ?? "");

const headings = () => [...container.querySelectorAll("h2")].map((h) => h.textContent?.trim() ?? "");

describe("MonitorTab", () => {
  it("renders the monitor panel with scan controls and collapsible sections", async () => {
    await mount(200);
    expect(headings()).toContain("Монітор");
    expect(buttons().some((t) => t.includes("Перевірити зараз"))).toBe(true);
    expect(buttons().some((t) => t.includes("Пауза моніторингу"))).toBe(true);
    const titles = headings();
    expect(titles).toContain("Джерела");
    expect(titles).toContain("CV і подача");
    const toggles = [...container.querySelectorAll("button[aria-expanded]")];
    expect(toggles.length).toBe(2);
    expect(toggles.every((b) => b.getAttribute("aria-expanded") === "false")).toBe(true);
  });

  it("sends you to the app's login page on 401, with no second login form", async () => {
    vi.mocked(goToLogin).mockClear();
    await mount(401);
    expect(goToLogin).toHaveBeenCalled();
    expect(container.querySelector('input[type="password"]')).toBeNull();
  });

  it("shows the demo snapshot: sources, new matches and the scan log", async () => {
    await mount(200, demoSnapshot());
    const text = container.textContent ?? "";
    expect(text).toContain("14джерел успішно читаються");
    expect(text).toContain("3нових збігів");
    expect(text).toContain("Журнал перевірок");
    expect(text).toContain("Потрібен парсер: 1");
  });

  it("shows the owner the statistics: companies, vacancies and the work on the Board", async () => {
    localStorage.setItem("jobSearchBuilder.status.v1", JSON.stringify({ a: { status: "applied", ts: 1 }, b: { status: "interview", ts: 1 }, c: { status: "hidden", ts: 1 } }));
    await mount(200);
    expect(headings()).toContain("Статистика");
    const text = container.textContent ?? "";
    expect(text).toContain("2\u00a0699читаються");
    expect(text).toContain("19нових збігів за добу");
    expect(text).toContain("2у Борді");
    expect(text).toContain("2подано");
    expect(text).toContain("1співбесід і оферів");
    expect(text).toContain("Сьогодні: 1\u00a0120 перевірок джерел за 42 тіків, помилок 43, нових збігів 4.");
  });

  it("draws the per-day charts with a readout, the cut-off day and a table", async () => {
    await mount(200, snapshot);
    const captions = Array.from(container.querySelectorAll("figcaption")).map((c) => c.textContent);
    expect(captions).toEqual(["Знайдено вакансій за день", "Нові збіги за день", "Перевірки джерел за день", "За 30 днів за джерелами", "Помилки перевірок за день"]);
    const readouts = Array.from(container.querySelectorAll("[data-testid=chart-readout]")).map((r) => r.textContent);
    // The last fixture day (i = 29): startups 8+4·3, DOU 3+1, ATS 2+2, sites 1+1.
    expect(readouts[0]).toMatch(/: 30 \(стартапи 20, DOU 4, ATS 4, сайти 2\)$/);
    expect(readouts[2]).toMatch(/: 4\u00a0600 перевірок за 310 тіків, помилок 260$/);
    expect(container.textContent).toMatch(/Обрізано вгорі: .+ — 961\./);
    expect(container.querySelectorAll("tbody tr")).toHaveLength(30);
    expect(container.textContent).toContain("Перевірки рахуються по днях з");
  });

  it("shows the scanner health: GitHub runs, overdue sources, today's errors and tick length", async () => {
    await mount(200, snapshot);
    const text = container.textContent ?? "";
    expect([...container.querySelectorAll("h3")].map((h) => h.textContent)).toContain("Сканер");
    expect(text).toContain("144 з 145запусків GitHub за добу успішні");
    expect(text).toContain("3 хв томуостанній запуск");
    expect(text).toContain("1 хв 47 ссередній запуск");
    expect(text).toContain("0джерел прострочено понад годину");
    // Today in the fixture: main 41 errors of 820 checks over 30 ticks of 900 s in total; startups 2 of 300.
    expect(text).toContain("5%помилок сьогодні: компанії");
    expect(text).toContain("1%помилок сьогодні: стартапи");
    expect(text).toContain("30 ссередній тік: компанії");
    const readouts = Array.from(container.querySelectorAll("[data-testid=chart-readout]")).map((r) => r.textContent);
    expect(readouts[3]).toMatch(/: помилок 260 з 4\u00a0600 перевірок; компанії 190 \(14%\), стартапи 70 \(2%\)$/);
  });

  it("has no statistics for a guest", async () => {
    await mount(200, snapshot, true);
    expect(headings()).not.toContain("Статистика");
  });
});
