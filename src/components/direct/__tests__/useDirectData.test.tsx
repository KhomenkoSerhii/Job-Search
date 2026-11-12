// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useDirectData } from "../useDirectData";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Probe() {
  const { data, needsLogin } = useDirectData();
  return createElement("div", { id: "out" }, `${data?.revision ?? "none"}|${needsLogin}|${data?.workerHeartbeat ?? "-"}`);
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const snapshot = (revision: number) => ({ revision, jobs: [], applications: [], sources: [] });

let container: HTMLDivElement;
let root: Root;
let revision = 1;
let unauthorized = false;
let heartbeat: string | null = null;
let fetchMock: ReturnType<typeof vi.fn>;

const out = () => container.querySelector("#out")!.textContent;
const calls = (fragment: string) => fetchMock.mock.calls.filter(([url]) => String(url).includes(fragment)).length;
const snapshotCalls = () => fetchMock.mock.calls.filter(([url]) => url === "/api/direct").length;
const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

beforeEach(async () => {
  vi.useFakeTimers();
  revision = 1;
  unauthorized = false;
  heartbeat = null;
  fetchMock = vi.fn(async (url: string) => {
    if (unauthorized) return json({ error: "Потрібен вхід" }, 401);
    if (String(url).includes("action=version")) return json({ revision, workerHeartbeat: heartbeat, lastScan: null });
    return json(snapshot(revision));
  });
  vi.stubGlobal("fetch", fetchMock);
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => { root.render(createElement(Probe)); });
  await advance(0);
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("useDirectData", () => {
  it("loads the snapshot once on mount", () => {
    expect(out()).toBe("1|false|-");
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
    expect(out()).toBe("1|false|2026-11-12T10:00:00Z");
    expect(snapshotCalls()).toBe(1);
  });

  it("reloads when the revision changes, but not more than once per 60 s", async () => {
    revision = 2;
    await advance(15_000);
    expect(snapshotCalls()).toBe(1);
    await advance(45_000);
    expect(snapshotCalls()).toBe(2);
    expect(out()).toBe("2|false|-");
  });

  it("asks for login on 401 and stops polling", async () => {
    unauthorized = true;
    await advance(15_000);
    expect(out()).toBe("1|true|-");
    const before = fetchMock.mock.calls.length;
    await advance(60_000);
    expect(fetchMock.mock.calls.length).toBe(before);
  });
});
