// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MotionProvider } from "../MotionProvider";
import { TabStage } from "../TabStage";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
// motion's reduced-motion flag is cached per module, hence a separate file from the reduced-motion tests
const reduceMotion = false;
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

describe("TabStage with motion enabled", () => {
    const wait = (ms: number) => act(async () => { await new Promise((r) => setTimeout(r, ms)); });
    const mount = async () => {
      await act(async () => root.render(<MotionProvider><Harness /></MotionProvider>));
    };

    it("at rest the active panel has no transform/filter and the stage no perspective", async () => {
      await mount();
      expect(panel("a").style.transform).toMatch(/^(none)?$/);
      expect(panel("a").style.filter).toMatch(/^(none)?$/);
      expect((panel("a").parentElement as HTMLElement).style.perspective).toBe("");
    });
    it("keeps outgoing visible but inert mid-transition, hides it after, and clears styles", async () => {
      await mount();
      await click("to-b");
      expect(panel("a").hidden).toBe(false);
      expect(panel("b").hidden).toBe(false);
      expect(panel("a").hasAttribute("inert")).toBe(true);
      expect(panel("a").getAttribute("aria-hidden")).toBe("true");
      expect(panel("b").hasAttribute("inert")).toBe(false);
      expect((panel("a").parentElement as HTMLElement).style.perspective).toBe("1200px");
      await wait(900);
      expect(panel("a").hidden).toBe(true);
      expect(panel("b").hidden).toBe(false);
      expect(panel("b").style.transform).toMatch(/^(none)?$/);
      expect(panel("b").style.filter).toMatch(/^(none)?$/);
      expect((panel("b").parentElement as HTMLElement).style.perspective).toBe("");
    });
    it("rapid A->B->C hides A immediately; only B (leaving) and C are visible", async () => {
      await mount();
      await click("to-b");
      await click("to-c");
      expect(panel("a").hidden).toBe(true);
      expect(panel("b").hidden).toBe(false);
      expect(panel("b").hasAttribute("inert")).toBe(true);
      expect(panel("c").hidden).toBe(false);
      await wait(900);
      expect(panel("b").hidden).toBe(true);
    });
  });

describe("TabStage guard", () => {
  it("does not leave the stage unsettled when the previous active id has no panel", async () => {
    function Ghost() {
      const [active, setActive] = useState("ghost");
      return (
        <>
          <button data-testid="go" onClick={() => setActive("a")} />
          <TabStage active={active} tabs={[{ id: "a", label: "A", content: <span>a</span> }]} />
        </>
      );
    }
    await act(async () => root.render(<Ghost />));
    await click("go");
    const stage = container.querySelector("[data-tab-panel]")!.parentElement as HTMLElement;
    expect(stage.style.perspective).toBe("");
    expect(stage.style.overflowX).toBe("");
  });
});
