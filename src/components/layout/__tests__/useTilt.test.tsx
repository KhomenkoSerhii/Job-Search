// @vitest-environment jsdom
import { act, createElement, useRef } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useTilt } from "../useTilt";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

function Probe() {
  const ref = useRef<HTMLDivElement>(null);
  useTilt(ref);
  return <div ref={ref} data-testid="t" />;
}

let container: HTMLDivElement;
let root: Root;

function stub(reduce: boolean, hover: boolean) {
  vi.stubGlobal("matchMedia", (query: string) => ({
    matches: query.includes("reduced-motion") ? reduce : query.includes("hover: hover") ? hover : false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    onchange: null,
    dispatchEvent: () => false,
  }));
}

async function move() {
  await act(async () => {
    root.render(createElement(Probe));
  });
  const el = container.firstElementChild as HTMLElement;
  el.getBoundingClientRect = () =>
    ({ left: 0, top: 0, width: 100, height: 100, right: 100, bottom: 100, x: 0, y: 0, toJSON() {} }) as DOMRect;
  await act(async () => {
    const ev = new Event("pointermove", { bubbles: true });
    Object.assign(ev, { clientX: 90, clientY: 10 });
    el.dispatchEvent(ev);
  });
  return el;
}

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  vi.unstubAllGlobals();
});

describe("useTilt", () => {
  it("sets a transform on pointermove when allowed, resets on leave", async () => {
    stub(false, true);
    const el = await move();
    expect(el.style.transform).toContain("perspective(700px)");
    await act(async () => {
      el.dispatchEvent(new Event("pointerleave"));
    });
    expect(el.style.transform).not.toContain("rotateX(");
  });
  it("does nothing under reduced motion", async () => {
    stub(true, true);
    expect((await move()).style.transform).toBe("");
  });
  it("does nothing without hover", async () => {
    stub(false, false);
    expect((await move()).style.transform).toBe("");
  });
});
