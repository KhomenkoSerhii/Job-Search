// @vitest-environment jsdom
import { act, createElement, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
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
  it("ul mode animates li children without nesting", async () => {
    const lis = [0, 1, 2].map((i) => <li key={i}>row-{i}</li>);
    await render(<Stagger as="ul" limit={2}>{lis}</Stagger>);
    expect(container.querySelectorAll("ul > li").length).toBe(3);
    expect(container.querySelectorAll("li[data-stagger]").length).toBe(2);
    expect(container.querySelector("li li")).toBeNull();
  });
  it("tbody mode animates tr children without nesting", async () => {
    const trs = [0, 1, 2].map((i) => (
      <tr key={i}>
        <td>cell-{i}</td>
      </tr>
    ));
    await render(
      <table>
        <Stagger as="tbody" limit={2}>{trs}</Stagger>
      </table>,
    );
    expect(container.querySelectorAll("tbody > tr").length).toBe(3);
    expect(container.querySelectorAll("tbody > tr[data-stagger]").length).toBe(2);
    expect(container.querySelector("tr tr")).toBeNull();
    expect(container.textContent).toContain("cell-2");
  });
  it("items added after mount do not get initial opacity 0", async () => {
    await render(<Stagger limit={12}>{items(1)}</Stagger>);
    await render(<Stagger limit={12}>{items(2)}</Stagger>);
    const late = container.querySelectorAll("[data-stagger]")[1] as HTMLElement;
    expect(late.style.opacity).not.toBe("0");
  });
  it("div mode with 15 unkeyed children emits no key warning", async () => {
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    const unkeyed = Array.from({ length: 15 }, (_, i) => createElement("span", null, `u-${i}`));
    // Variadic children: static positions, so only Stagger itself could cause a key warning.
    await render(createElement(Stagger, { limit: 12 }, ...unkeyed));
    expect(container.textContent).toContain("u-14");
    const keyWarnings = err.mock.calls.filter((c) => String(c[0]).includes("key"));
    err.mockRestore();
    expect(keyWarnings).toEqual([]);
  });
  it("keyed li children keep identity across a reorder", async () => {
    function Row({ label }: { label: string }) {
      const [n, setN] = useState(0);
      return (
        <li onClick={() => setN(n + 1)}>
          {label}:{n}
        </li>
      );
    }
    const list = (order: string[]) => (
      <Stagger as="ul">{order.map((k) => <Row key={k} label={k} />)}</Stagger>
    );
    await render(list(["a", "b"]));
    const lis = () => Array.from(container.querySelectorAll("li"));
    await act(async () => lis()[0].click());
    expect(lis()[0].textContent).toBe("a:1");
    await render(list(["b", "a"]));
    expect(lis().map((l) => l.textContent)).toEqual(["b:0", "a:1"]);
  });
});
