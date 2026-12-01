// @vitest-environment jsdom
import { act, createElement, useEffect } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useDirectNotifier } from "../useDirectNotifier";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const job = (id: string) => ({ id, company: "Acme", title: id, isNew: true, viewed: false, closed: false, match: { kind: "match" } });
const snap = (...ids: string[]) => ({ jobs: ids.map(job) }) as never;

let container: HTMLDivElement;
let root: Root;
let notify: ReturnType<typeof vi.fn<(...a: unknown[]) => void>>;
let setEnabled: (v: boolean) => void;

function Probe({ data }: { data: never }) {
  const [, set] = useDirectNotifier(data);
  useEffect(() => { setEnabled = set; });
  return null;
}
const render = (data: never) => act(async () => { root.render(createElement(Probe, { data })); });

beforeEach(() => {
  const store = new Map<string, string>();
  vi.stubGlobal("localStorage", {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, String(v)),
    removeItem: (k: string) => void store.delete(k),
    clear: () => store.clear(),
  });
  notify = vi.fn<(...a: unknown[]) => void>();
  vi.stubGlobal("Notification", Object.assign(function (this: unknown, ...a: unknown[]) { notify(...a); }, { permission: "granted" }));
  container = document.createElement("div");
  root = createRoot(container);
});
afterEach(() => { act(() => root.unmount()); vi.unstubAllGlobals(); });

describe("useDirectNotifier", () => {
  it("sets a baseline, then notifies once about a new match", async () => {
    await render(snap("a"));
    await act(async () => setEnabled(true));
    expect(notify).not.toHaveBeenCalled();
    await render(snap("a", "b"));
    expect(notify).toHaveBeenCalledTimes(1);
    await render(snap("a", "b"));
    expect(notify).toHaveBeenCalledTimes(1);
  });

  it("does nothing while disabled", async () => {
    await render(snap("a"));
    await render(snap("a", "b"));
    expect(notify).not.toHaveBeenCalled();
  });
});
