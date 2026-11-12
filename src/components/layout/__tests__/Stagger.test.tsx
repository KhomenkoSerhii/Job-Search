// @vitest-environment jsdom
import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { MotionProvider } from "../MotionProvider";
import { Stagger } from "../Stagger";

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

const items = (n: number) => Array.from({ length: n }, (_, i) => createElement("span", { key: i }, `item-${i}`));
const render = (el: React.ReactElement) =>
  act(async () => {
    root.render(<MotionProvider>{el}</MotionProvider>);
  });

describe("Stagger", () => {
  it("renders all children, only first `limit` in motion wrappers", async () => {
    await render(<Stagger limit={3}>{items(5)}</Stagger>);
    expect(container.textContent).toContain("item-4");
    expect(container.querySelectorAll("[data-stagger]").length).toBe(3);
  });
  it("supports ul with li wrappers", async () => {
    await render(<Stagger as="ul" limit={2}>{items(3)}</Stagger>);
    expect(container.querySelectorAll("ul > li").length).toBe(3);
    expect(container.querySelectorAll("li[data-stagger]").length).toBe(2);
  });
  it("items added after mount do not get initial opacity 0", async () => {
    await render(<Stagger limit={12}>{items(1)}</Stagger>);
    await render(<Stagger limit={12}>{items(2)}</Stagger>);
    const late = container.querySelectorAll("[data-stagger]")[1] as HTMLElement;
    expect(late.style.opacity).not.toBe("0");
  });
});
