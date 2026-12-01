// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { DirectCardSkeletons, FilterRowSkeleton } from "../skeletons";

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

describe("DirectCardSkeletons", () => {
  it("uses the real vacancy card shell and grid, hidden from assistive tech", async () => {
    await act(async () => { root.render(<DirectCardSkeletons count={3} />); });
    const grid = container.firstElementChild!;
    expect(grid.getAttribute("aria-hidden")).toBe("true");
    expect(grid.className).toContain("xl:grid-cols-3");
    const cards = container.querySelectorAll(".direct-job-card > .direct-job-card-content");
    expect(cards.length).toBe(3);
    // company line, title, chips, score/location, arrangement pill and the action row
    expect(cards[0].querySelector(".border-t")).not.toBeNull();
    expect(cards[0].querySelectorAll(".react-loading-skeleton").length).toBeGreaterThanOrEqual(12);
  });

  it("renders a filter row placeholder", async () => {
    await act(async () => { root.render(<FilterRowSkeleton checks={2} />); });
    expect(container.querySelectorAll(".react-loading-skeleton").length).toBe(3);
  });
});
