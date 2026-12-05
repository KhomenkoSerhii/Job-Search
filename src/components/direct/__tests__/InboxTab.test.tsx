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
import type { InboxSegment } from "@/lib/direct/inbox";
import { demoInbox, demoJob } from "@/lib/demo/data";
import { parseInboxQuery } from "@/lib/direct/inbox";
import InboxTab from "../InboxTab";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
notifyManager.setScheduler((cb) => cb());

const job = (id: string, extra = {}) => ({
  id, sourceId: "s", company: "Acme", title: `Job ${id}`, url: `https://acme.example/${id}`, applyUrl: "", locations: ["Remote"],
  published: "2026-11-20", postedAt: "2026-11-20T00:00:00+00:00", firstSeen: "2026-12-01T10:00:00.000Z", role: "frontend", seniority: null,
  regions: [], openToUa: true, salary: null, stack: ["React"], flags: [], remote: "remote", viewed: false, matchKind: "match", score: 71, ...extra,
});
const snapshot = { revision: 1, sources: [], jobs: [], applications: [], lanes: { main: null, startups: null } };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

let container: HTMLDivElement;
let root: Root;
let fetchMock: ReturnType<typeof vi.fn>;
let open: ReturnType<typeof vi.fn>;
let viewedStatus: number;
let wide: boolean;
let segment: InboxSegment;
let onSegment: ReturnType<typeof vi.fn<(s: InboxSegment) => void>>;

const calls = (prefix: string) => fetchMock.mock.calls.map(([u]) => String(u)).filter((u) => u.startsWith(prefix));
const posts = () => fetchMock.mock.calls.filter(([, init]) => (init as RequestInit | undefined)?.method === "POST").map(([u, init]) => [String(u), JSON.parse(String((init as RequestInit).body))]);
const rows = () => [...container.querySelectorAll("[data-inbox-row]")].map((r) => /Job [a-c]/.exec(r.textContent ?? "")?.[0]);
const current = () => /Job [a-c]/.exec(container.querySelector('[aria-current="true"]')?.textContent ?? "")?.[0];
const button = (label: RegExp) => [...document.querySelectorAll("button")].find((b) => label.test((b.textContent ?? "").trim()))!;
const click = (el: HTMLElement) => act(async () => { el.click(); });
const key = (code: string, target: EventTarget = document.body) => act(async () => { target.dispatchEvent(new KeyboardEvent("keydown", { code, bubbles: true, cancelable: true })); });

async function render() {
  await act(async () => {
    root.render(
      <QueryClientProvider client={makeQueryClient()}>
        <I18nProvider><MotionProvider><InboxTab segment={segment} onSegment={onSegment} /></MotionProvider></I18nProvider>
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
  viewedStatus = 200;
  wide = true;
  segment = "matches";
  onSegment = vi.fn<(s: InboxSegment) => void>();
  fetchMock = vi.fn(async (input: unknown, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith("/api/direct/inbox")) return reply({ jobs: [job("a"), job("b"), job("c", { matchKind: "skip", score: null })], nextCursor: null, counts: { matches: 3, engineering: 8, startups: 1 } });
    if (url.includes("action=job")) return reply({ id: "x", description: "Full description", match: { kind: "match", score: 71, reason: "React in the title", evidence: ["React 19"] } });
    if (init?.method === "POST") return reply(viewedStatus === 200 ? { ok: true } : { error: "db down" }, viewedStatus);
    return reply(snapshot);
  });
  open = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubGlobal("open", open);
  vi.stubGlobal("matchMedia", () => ({ matches: wide, addEventListener() {}, removeEventListener() {} }));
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

describe("InboxTab", () => {
  it("lists a segment with counts and shows the first row with its match reason and description", async () => {
    await render();
    expect(calls("/api/direct/inbox")[0]).toMatch(/openToUa=1.*sort=posted.*segment=matches/);
    expect(rows()).toEqual(["Job a", "Job b", "Job c"]);
    expect(current()).toBe("Job a");
    expect(container.textContent).toContain("Усі інженерні 8");
    expect(container.textContent).toContain("React in the title");
    const scores = [...container.querySelectorAll("[data-inbox-row]")].map((r) => /\d+\/100/.exec(r.textContent ?? "")?.[0]);
    expect(scores).toEqual(["71/100", "71/100", undefined]);
    expect(container.querySelector("article")?.textContent).toContain("71/100");
    expect(container.textContent).toContain("Full description");
  });

  it("asks the page to switch the segment", async () => {
    await render();
    await click(button(/^Стартапи/));
    expect(onSegment).toHaveBeenCalledWith("startups");
  });

  it("loads the segment it is given, whatever was saved, and refetches when a filter changes", async () => {
    localStorage.setItem("jobSearchBuilder.inbox.filter.v1", JSON.stringify({ segment: "engineering" }));
    segment = "startups";
    await render();
    expect(calls("/api/direct/inbox")[0]).toContain("segment=startups");
    await click(button(/^Переглянуті$/));
    expect(calls("/api/direct/inbox").at(-1)).toContain("show=viewed");
    await click(button(/^AI-native$/));
    expect(calls("/api/direct/inbox").at(-1)).toContain("aiNative=1");
    await click(button(/інші інженерні/));
    expect(calls("/api/direct/inbox").at(-1)).toContain("includeOther=1");
  });

  it("hides a row, selects the next one, and brings it back on undo", async () => {
    await render();
    await click(button(/^Сховати/));
    expect(rows()).toEqual(["Job b", "Job c"]);
    expect(current()).toBe("Job b");
    expect(container.textContent).toContain("Збіги 2");
    expect(posts()).toEqual([["/api/direct", { action: "viewed", jobId: "a", viewed: true }]]);
    await click(button(/^Повернути/));
    expect(rows()).toEqual(["Job a", "Job b", "Job c"]);
    expect(current()).toBe("Job a");
    expect(posts().at(-1)).toEqual(["/api/direct", { action: "viewed", jobId: "a", viewed: false }]);
  });

  it("puts the row back and reports the error when hiding fails", async () => {
    viewedStatus = 500;
    await render();
    await click(button(/^Сховати/));
    expect(rows()).toEqual(["Job a", "Job b", "Job c"]);
    expect(container.querySelector('[role="alert"]')?.textContent).toContain("db down");
  });

  it("works from the keyboard by physical key, but not while typing", async () => {
    await render();
    await key("KeyJ");
    expect(current()).toBe("Job b");
    await key("ArrowUp");
    expect(current()).toBe("Job a");
    await key("KeyS");
    expect(JSON.parse(localStorage.getItem("jobSearchBuilder.status.v1")!)["https://acme.example/a"].status).toBe("star");
    await key("Enter");
    expect(open).toHaveBeenCalledWith("https://acme.example/a", "_blank", "noopener,noreferrer");
    await key("KeyJ");
    await key("KeyK");
    await key("KeyH", container.querySelector('input[aria-label="Пошук у вхідних"]')!);
    expect(rows()).toHaveLength(3);
    await key("KeyH");
    expect(rows()).toEqual(["Job b", "Job c"]);
  });

  it("marks a vacancy as viewed when it is opened, keeps its row, and can still hide it", async () => {
    await render();
    const link = [...container.querySelectorAll("a")].find((a) => /Відкрити/.test(a.textContent ?? ""))!;
    link.addEventListener("click", (e) => e.preventDefault());
    await click(link);
    expect(posts()).toEqual([["/api/direct", { action: "viewed", jobId: "a", viewed: true }]]);
    expect(rows()).toEqual(["Job a", "Job b", "Job c"]);
    expect(container.querySelector("[data-inbox-row]")?.textContent).toContain("Переглянуто");
    await click(link);
    expect(posts()).toHaveLength(1);
    await key("KeyH");
    expect(rows()).toEqual(["Job b", "Job c"]);
  });

  it("only changes the label in the list of all vacancies", async () => {
    localStorage.setItem("jobSearchBuilder.inbox.filter.v1", JSON.stringify({ show: "all" }));
    await render();
    await key("KeyH");
    expect(rows()).toEqual(["Job a", "Job b", "Job c"]);
    expect(container.querySelector("[data-inbox-row]")?.textContent).toContain("Переглянуто");
    await click(button(/^Зняти позначку/));
    expect(container.querySelector("[data-inbox-row]")?.textContent).not.toContain("Переглянуто");
    expect(posts().map(([, body]) => body.viewed)).toEqual([true, false]);
  });

  it("asks before removing a job that has moved on the Board", async () => {
    localStorage.setItem("jobSearchBuilder.status.v1", JSON.stringify({ "https://acme.example/a": { status: "interview", ts: 1 } }));
    const confirm = vi.fn(() => false);
    vi.stubGlobal("confirm", confirm);
    await render();
    await click(button(/У Борді/));
    expect(confirm).toHaveBeenCalled();
    expect(JSON.parse(localStorage.getItem("jobSearchBuilder.status.v1")!)["https://acme.example/a"].status).toBe("interview");
  });

  it("has no cover letter or application buttons", async () => {
    await render();
    expect(button(/^Лист/)).toBeUndefined();
    expect(container.querySelector('[aria-label="Мова листа"]')).toBeNull();
    expect(button(/Підготувати заявку/)).toBeUndefined();
  });

  it("opens the details over the list on a narrow screen and goes back", async () => {
    wide = false;
    await render();
    await click([...container.querySelectorAll<HTMLElement>("[data-inbox-row]")][1]);
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain("Job b");
    await click(button(/Назад/));
    expect(document.querySelector('[role="dialog"]')).toBeNull();
  });

  it("sends you to the app's login page on 401, with no second login form", async () => {
    vi.mocked(goToLogin).mockClear();
    fetchMock.mockImplementation(async () => reply({ error: "Потрібен вхід" }, 401));
    await render();
    expect(goToLogin).toHaveBeenCalled();
    expect(container.querySelector('input[type="password"]')).toBeNull();
  });

  it("works on the demo data a guest gets", async () => {
    fetchMock.mockImplementation(async (input: unknown) => {
      const url = new URL(String(input), "http://localhost");
      if (url.pathname === "/api/direct/inbox") {
        const query = parseInboxQuery(url.searchParams);
        return reply(demoInbox(query.filter, query.cursor));
      }
      if (url.searchParams.get("action") === "job") return reply(demoJob(url.searchParams.get("id")!));
      return reply(snapshot);
    });
    await render();
    const titles = [...container.querySelectorAll("[data-inbox-row]")].map((r) => r.textContent ?? "");
    expect(titles[0]).toContain("Senior Frontend Engineer (React)");
    expect(titles.some((t) => t.includes("Orbitwell"))).toBe(false);
    expect(container.textContent).toContain("React / Next.js frontend-роль");
    expect(container.querySelector("article")?.textContent).toContain("You will build the editor and the review flow");
  });
});
