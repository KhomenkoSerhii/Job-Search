// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { I18nProvider } from "@/hooks/useI18n";
import { MotionProvider } from "@/components/layout/MotionProvider";
import { FullScanPanel } from "../FullScanPanel";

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

const render = (progress: React.ComponentProps<typeof FullScanPanel>["progress"]) =>
  act(async () => {
    root.render(
      <I18nProvider><MotionProvider>
        <FullScanPanel scan={{ id: "x", status: "running", startedAt: "2026-11-12T10:00:00Z" } as never} progress={progress} busy={false} title="T" description="D" startLabel="S" onAction={() => {}} />
      </MotionProvider></I18nProvider>,
    );
  });

describe("FullScanPanel progress", () => {
  it("shows done/total, percentage, breakdown and aria values", async () => {
    await render({ total: 8, pending: 4, ok: 2, error: 1, skipped: 1 });
    expect(container.textContent).toContain("4 з 8 компаній · 50%");
    expect(container.textContent).toContain("успішно 2 · помилки 1 · пропущено 1");
    const bar = container.querySelector('[role="progressbar"]')!;
    expect(bar.getAttribute("aria-valuenow")).toBe("4");
    expect(bar.getAttribute("aria-valuemax")).toBe("8");
  });
  it("hides progress when absent", async () => {
    await render(null);
    expect(container.querySelector('[role="progressbar"]')).toBeNull();
  });
});
