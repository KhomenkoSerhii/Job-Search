// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { InboxRowSkeletons } from "../skeletons";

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

describe("InboxRowSkeletons", () => {
  it("uses the real row shell with a title, date, company and salary, hidden from assistive tech", async () => {
    await act(async () => { root.render(<InboxRowSkeletons count={3} />); });
    expect(container.firstElementChild!.getAttribute("aria-hidden")).toBe("true");
    const rows = container.querySelectorAll(".card-surface");
    expect(rows.length).toBe(3);
    expect(rows[0].querySelectorAll(".react-loading-skeleton").length).toBe(4);
  });
});
