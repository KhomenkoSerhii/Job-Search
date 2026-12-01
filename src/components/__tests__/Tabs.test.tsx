// @vitest-environment jsdom
import { act, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MotionProvider } from "../layout/MotionProvider";
import { Tabs } from "../Tabs";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;
beforeEach(() => {
  window.matchMedia = ((q: string) => ({
    matches: q.includes("reduce"),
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

const tabs = [
  { id: "a", label: "A", content: <span>ca</span> },
  { id: "b", label: "B", content: <span>cb</span> },
];

function Harness({ variant, spy }: { variant?: "pills" | "underline"; spy?: (id: string) => void }) {
  const [active, setActive] = useState("a");
  return (
    <MotionProvider>
      <Tabs
        label="Views"
        variant={variant}
        tabs={tabs}
        active={active}
        onChange={(id) => {
          spy?.(id);
          setActive(id);
        }}
      />
    </MotionProvider>
  );
}

describe("Tabs variants", () => {
  it("underline renders pressed buttons without the pill panel and calls onChange", () => {
    const spy = vi.fn();
    act(() => root.render(<Harness variant="underline" spy={spy} />));
    const group = container.querySelector('[role="group"]') as HTMLElement;
    expect(group.getAttribute("aria-label")).toBe("Views");
    expect(group.className).not.toContain("panel");
    expect(group.className).toContain("border-b");
    const [a, b] = Array.from(container.querySelectorAll<HTMLButtonElement>("button[data-tour-tab]"));
    expect(a.getAttribute("aria-pressed")).toBe("true");
    expect(b.getAttribute("aria-pressed")).toBe("false");
    act(() => b.click());
    expect(spy).toHaveBeenCalledWith("b");
    expect(b.getAttribute("aria-pressed")).toBe("true");
  });

  it("pills (default) keeps the panel rail", () => {
    act(() => root.render(<Harness />));
    expect((container.querySelector('[role="group"]') as HTMLElement).className).toContain("panel");
  });
});
