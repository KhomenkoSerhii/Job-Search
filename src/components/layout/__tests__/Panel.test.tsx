// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MotionProvider } from "../MotionProvider";
import { Panel, PanelFooter } from "../Panel";
import { StatTiles } from "../StatTiles";

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

const render = (el: React.ReactElement) =>
  act(async () => {
    root.render(<MotionProvider>{el}</MotionProvider>);
  });

describe("Panel", () => {
  it("renders title, count and footer start/end", async () => {
    await render(
      <Panel
        title="Jobs"
        count={3}
        id="p1"
        data-tour="tour-x"
        footer={<PanelFooter start="left-act" end="right-act" />}
      >
        <p>body</p>
      </Panel>,
    );
    const section = container.querySelector("section.panel")!;
    expect(section.id).toBe("p1");
    expect(section.getAttribute("data-tour")).toBe("tour-x");
    expect(container.querySelector("h2")!.textContent).toContain("Jobs");
    expect(container.textContent).toContain("3");
    expect(container.textContent).toContain("left-act");
    expect(container.textContent).toContain("right-act");
    expect(container.textContent).toContain("body");
    expect(container.querySelector("button")).toBeNull();
  });

  it("collapses the body and toggles aria-expanded", async () => {
    await render(
      <Panel title="T" collapsible defaultOpen>
        <p>body-text</p>
      </Panel>,
    );
    const btn = () => container.querySelector("button")!;
    expect(btn().getAttribute("aria-expanded")).toBe("true");
    expect(container.textContent).toContain("body-text");
    await act(async () => btn().click());
    expect(btn().getAttribute("aria-expanded")).toBe("false");
    await vi.waitFor(() => expect(container.textContent).not.toContain("body-text"));
  });
});

describe("StatTiles", () => {
  it("renders label and value", async () => {
    await render(<StatTiles items={[{ label: "Total", value: 7, tone: "ok" }]} />);
    expect(container.textContent).toContain("Total");
    expect(container.textContent).toContain("7");
  });
});
