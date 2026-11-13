"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";

/** Classes for the Panel used as the sticky left sidebar (pass to <Panel>). */
export const SIDEBAR_PANEL_CLASS =
  "lg:sticky lg:top-4 lg:flex lg:max-h-[var(--sidebar-max,calc(100vh-2rem))] lg:flex-col";
export const SIDEBAR_BODY_CLASS = "lg:min-h-0 lg:flex-1 lg:overflow-y-auto";

/** Sticky 360px left sidebar at lg, stacked on top below lg; children go in the right column. */
export function SidebarLayout({ sidebar, children }: { sidebar: ReactNode; children: ReactNode }) {
  const gridRef = useRef<HTMLDivElement>(null);

  // Cap the sidebar height from its live position so its pinned footer stays in the viewport.
  useLayoutEffect(() => {
    const grid = gridRef.current;
    const mq = window.matchMedia("(min-width: 1024px)");
    let raf = 0;
    const update = () => {
      raf = 0;
      const el = grid?.firstElementChild as HTMLElement | null;
      if (!el) return;
      if (!mq.matches) {
        el.style.removeProperty("--sidebar-max");
        return;
      }
      const top = Math.max(el.getBoundingClientRect().top, 16);
      el.style.setProperty("--sidebar-max", `${Math.max(window.innerHeight - top - 16, 0)}px`);
    };
    const schedule = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("resize", schedule);
    mq.addEventListener("change", schedule);
    // Content above the grid can change size without any scroll/resize event.
    const ro = new ResizeObserver(schedule);
    ro.observe(document.body);
    return () => {
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", schedule);
      mq.removeEventListener("change", schedule);
      ro.disconnect();
      (grid?.firstElementChild as HTMLElement | null)?.style.removeProperty("--sidebar-max");
    };
  }, []);

  return (
    <div ref={gridRef} className="grid items-start gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
      {sidebar}
      {children}
    </div>
  );
}
