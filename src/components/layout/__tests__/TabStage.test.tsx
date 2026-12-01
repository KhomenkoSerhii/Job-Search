// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MotionProvider } from "../MotionProvider";
import { TabStage } from "../TabStage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
const reduceMotion = true;
beforeEach(() => {
  window.matchMedia = ((q: string) => ({
    matches: reduceMotion && q.includes("reduce"),
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    onchange: null,
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

function Counter() {
  const [n, setN] = useState(0);
  return <button data-testid="ctr" onClick={() => setN(n + 1)}>count-{n}</button>;
}

function Harness() {
  const [active, setActive] = useState("a");
  return (
    <>
      <button data-testid="to-c" onClick={() => setActive("c")} />
      <button data-testid="to-a" onClick={() => setActive("a")} />
      <button data-testid="to-b" onClick={() => setActive("b")} />
      <TabStage
        active={active}
        tabs={[
          { id: "a", label: "A", content: <Counter /> },
          { id: "b", label: "B", content: <span>content-b</span> },
          { id: "c", label: "C", content: <span>content-c</span> },
        ]}
      />
    </>
  );
}

const click = (id: string) =>
  act(async () => {
    (container.querySelector(`[data-testid="${id}"]`) as HTMLElement).click();
  });
const panel = (id: string) => container.querySelector(`[data-tab-panel="${id}"]`) as HTMLElement;

describe("TabStage", () => {
  it("keeps all tabs in the DOM, only the active one visible", async () => {
    await act(async () => root.render(<MotionProvider><Harness /></MotionProvider>));
    expect(container.textContent).toContain("content-b");
    expect(panel("a").hidden).toBe(false);
    expect(panel("b").hidden).toBe(true);
    await click("to-b");
    expect(panel("a").hidden).toBe(true);
    expect(panel("b").hidden).toBe(false);
  });
  it("switches instantly with no transition styles", async () => {
    await act(async () => root.render(<MotionProvider><Harness /></MotionProvider>));
    await click("to-c");
    expect(panel("a").hidden).toBe(true);
    expect(panel("c").hidden).toBe(false);
    expect(panel("c").style.transform).toBe("");
    expect(panel("c").hasAttribute("inert")).toBe(false);
    expect((panel("c").parentElement as HTMLElement).style.perspective).toBe("");
  });
  it("preserves child state across switches", async () => {
    await act(async () => root.render(<MotionProvider><Harness /></MotionProvider>));
    await click("ctr");
    await click("ctr");
    await click("to-b");
    await click("to-a");
    expect(container.querySelector('[data-testid="ctr"]')!.textContent).toBe("count-2");
  });
});
