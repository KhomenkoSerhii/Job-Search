// @vitest-environment jsdom
import { act, createElement, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClientProvider, notifyManager, type QueryClient } from "@tanstack/react-query";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { goToLogin } from "@/lib/go-to-login";

vi.mock("@/lib/go-to-login", () => ({ goToLogin: vi.fn() }));
import { makeQueryClient } from "@/components/QueryProvider";
import { useDirectData } from "../useDirectData";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// TanStack Query batches notifications with setTimeout(0); run them inline so
// fake-timer advances show their results without an extra tick.
notifyManager.setScheduler((cb) => cb());

type Hook = ReturnType<typeof useDirectData>;
// Latest hook result of the "out" probe, for calling its actions from tests.
const latest: { current: Hook | null } = { current: null };
const hook = () => latest.current!;

function Probe({ id = "out" }: { id?: string }) {
  const h = useDirectData();
  useEffect(() => {
    if (id === "out") latest.current = h;
  });
  return createElement("div", { id }, `${h.data?.revision ?? "none"}|${h.needsLogin}|${h.data?.workerHeartbeat ?? "-"}|${h.busy}`);
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const snapshot = (revision: number) => ({ revision, jobs: [], applications: [], sources: [] });

let container: HTMLDivElement;
let root: Root;
let queryClient: QueryClient;
const mount = (...ids: string[]) =>
  act(async () => {
    root.render(
      createElement(QueryClientProvider, { client: queryClient }, ...ids.map((id) => createElement(Probe, { key: id, id }))),
    );
  });
let revision = 1;
let unauthorized = false;
let heartbeat: string | null = null;
let fetchMock: ReturnType<typeof vi.fn>;

const out = () => container.querySelector("#out")!.textContent;
const calls = (fragment: string) => fetchMock.mock.calls.filter(([url]) => String(url).includes(fragment)).length;
const snapshotCalls = () => fetchMock.mock.calls.filter(([url, init]) => url === "/api/direct" && !init?.method).length;
const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

beforeEach(async () => {
  vi.useFakeTimers();
  revision = 1;
  unauthorized = false;
  heartbeat = null;
  fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
    if (unauthorized) return json({ error: "Потрібен вхід" }, 401);
    if (String(url).includes("action=version")) return json({ revision, workerHeartbeat: heartbeat, lastScan: null });
    if (init?.method === "POST") {
      revision += 1;
      return json({ ok: true });
    }
    return json(snapshot(revision));
  });
  vi.stubGlobal("fetch", fetchMock);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  queryClient = makeQueryClient();
  await mount("out");
  await advance(0);
});

afterEach(() => {
  act(() => root.unmount());
  queryClient.clear();
  container.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("useDirectData", () => {
  it("loads the snapshot once on mount", () => {
    expect(out()).toBe("1|false|-|false");
    expect(snapshotCalls()).toBe(1);
  });

  it("does not reload while the revision is unchanged", async () => {
    await advance(75_000);
    expect(calls("action=version")).toBeGreaterThan(0);
    expect(snapshotCalls()).toBe(1);
  });

  it("merges heartbeat changes without reloading the snapshot", async () => {
    heartbeat = "2026-11-12T10:00:00Z";
    await advance(15_000);
    expect(out()).toBe("1|false|2026-11-12T10:00:00Z|false");
    expect(snapshotCalls()).toBe(1);
  });

  it("reloads when the revision changes, but not more than once per 60 s", async () => {
    revision = 2;
    await advance(15_000);
    expect(snapshotCalls()).toBe(1);
    await advance(45_000);
    expect(snapshotCalls()).toBe(2);
    expect(out()).toBe("2|false|-|false");
  });

  it("goes to the login page on 401 and stops polling", async () => {
    vi.mocked(goToLogin).mockClear();
    unauthorized = true;
    await advance(15_000);
    expect(out()).toBe("1|true|-|false");
    expect(goToLogin).toHaveBeenCalledTimes(1);
    const before = fetchMock.mock.calls.length;
    await advance(60_000);
    expect(fetchMock.mock.calls.length).toBe(before);
  });

  it("shares one snapshot between components that use the hook", async () => {
    await mount("out", "second");
    expect(container.querySelector("#second")!.textContent).toBe("1|false|-|false");
    expect(snapshotCalls()).toBe(1);
  });

  it("refetches the snapshot after an action and returns its response", async () => {
    let result: unknown;
    await act(async () => {
      result = await hook().action({ action: "settings", autoApply: true });
    });
    expect(result).toEqual({ ok: true });
    expect(snapshotCalls()).toBe(2);
    expect(out()).toBe("2|false|-|false");
  });

  it("reports an action error without locking", async () => {
    fetchMock.mockImplementationOnce(async () => json({ error: "boom" }, 500));
    await act(async () => {
      await hook().action({ action: "settings" });
    });
    expect(hook().error).toBe("boom");
    expect(out()).toBe("1|false|-|false");
  });

  it("logout drops cached data and leaves for the login page", async () => {
    vi.mocked(goToLogin).mockClear();
    await act(async () => {
      await hook().logout();
    });
    expect(out()).toBe("none|true|-|false");
    expect(goToLogin).toHaveBeenCalledTimes(1);
    const before = fetchMock.mock.calls.length;
    await advance(30_000);
    expect(fetchMock.mock.calls.length).toBe(before);
  });

  it("loads a job once and serves repeats from the cache", async () => {
    fetchMock.mockImplementation(async (url: string) =>
      String(url).includes("action=job") ? json({ id: "j1", description: "d" }) : json(snapshot(revision)),
    );
    await act(async () => {
      await hook().loadJob("j1");
      await hook().loadJob("j1");
    });
    expect(calls("action=job")).toBe(1);
  });
});
