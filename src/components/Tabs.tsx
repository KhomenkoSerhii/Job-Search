"use client";

import { useLayoutEffect, useRef, useState } from "react";
import * as m from "motion/react-m";
import { TabStage, type TabDef } from "@/components/layout/TabStage";
import { cn } from "@/lib/utils";

export type { TabDef };

export function Tabs({
  tabs,
  active,
  onChange,
  label,
  variant = "pills",
}: {
  tabs: TabDef[];
  active: string;
  onChange: (id: string) => void;
  label?: string;
  variant?: "pills" | "underline";
}) {
  const underline = variant === "underline";
  const railRef = useRef<HTMLDivElement>(null);
  const [pill, setPill] = useState<{ x: number; w: number } | null>(null);

  // Slide the pill with a transform from the active button's geometry
  // (layoutId would need the larger domMax bundle).
  useLayoutEffect(() => {
    const rail = railRef.current;
    if (!rail) return;
    const measure = () => {
      const btn = rail.querySelector<HTMLElement>(`[data-tour-tab="${active}"]`);
      if (btn) setPill((p) => (p && p.x === btn.offsetLeft && p.w === btn.offsetWidth ? p : { x: btn.offsetLeft, w: btn.offsetWidth }));
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(rail);
    rail.querySelectorAll("button").forEach((b) => ro.observe(b));
    return () => ro.disconnect();
  }, [active, tabs]);

  return (
    <div>
      <div className="mb-4.5 overflow-x-auto pb-1">
        <div
          ref={railRef}
          role={label ? "group" : undefined}
          aria-label={label}
          className={cn(
            "relative inline-flex flex-nowrap whitespace-nowrap",
            underline ? "min-w-full gap-5 border-b border-(--border)" : "panel gap-1 rounded-xl p-1",
          )}
        >
          {pill && underline ? (
            <m.span
              aria-hidden
              className="absolute bottom-0 left-0 h-0.5 rounded-full"
              style={{ width: pill.w, background: "var(--accent)" }}
              initial={false}
              animate={{ x: pill.x }}
              transition={{ type: "spring", stiffness: 500, damping: 40 }}
            />
          ) : null}
          {pill && !underline ? (
            <m.span
              aria-hidden
              className="absolute left-0 top-1 bottom-1 rounded-[9px]"
              style={{ width: pill.w, background: "var(--nav-active, var(--accent-grad))" }}
              initial={false}
              animate={{ x: pill.x }}
              transition={{ type: "spring", stiffness: 500, damping: 40 }}
            />
          ) : null}
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              data-tour-tab={t.id}
              aria-pressed={active === t.id}
              onClick={() => onChange(t.id)}
              style={!underline && active === t.id && !pill ? { background: "var(--nav-active, var(--accent-grad))" } : undefined}
              className={cn(
                "relative z-1 inline-flex shrink-0 items-center gap-1.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-(--accent)",
                underline
                  ? cn(
                      "h-9 rounded-sm text-sm font-semibold",
                      active === t.id ? "text-(--fg)" : "text-(--muted) hover:text-(--fg)",
                      active === t.id && !pill && "shadow-[inset_0_-2px_0_var(--accent)]",
                    )
                  : cn(
                      "h-8 rounded-[9px] px-3.5 text-sm font-medium",
                      active === t.id ? "text-(--nav-active-fg)" : "text-(--muted) hover:text-(--fg)",
                    ),
              )}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>
      <TabStage tabs={tabs} active={active} />
    </div>
  );
}
