"use client";

import { useState, type ReactNode } from "react";
import * as m from "motion/react-m";
import { useReducedMotion } from "motion/react";

export interface TabDef {
  id: string;
  label: ReactNode;
  content: ReactNode;
}

const EASE = [0.6, 0, 0.2, 1] as const;
const DURATION = 0.45;

const variants = {
  // Resting (active) pose.
  active: {
    opacity: 1,
    filter: "blur(0px)",
    transform: "translateZ(0px) rotateX(0deg)",
    transition: { duration: DURATION, ease: EASE },
  },
  // Outgoing: recede into the screen.
  exit: {
    opacity: 0,
    filter: "blur(4px)",
    transform: "translateZ(-260px) rotateX(18deg)",
    transition: { duration: DURATION, ease: EASE },
  },
  // Parked (hidden) pose = the incoming start pose, applied instantly.
  parked: {
    opacity: 0,
    filter: "blur(0px)",
    transform: "translateZ(220px) rotateX(-10deg)",
    transition: { duration: 0 },
  },
};

/**
 * Renders every tab (state is preserved) and plays a depth transition between
 * them. Inactive tabs are `hidden` once their exit animation finishes; the
 * outgoing tab is overlaid absolutely so page height follows the incoming tab.
 */
export function TabStage({ tabs, active }: { tabs: TabDef[]; active: string }) {
  const reduce = useReducedMotion();
  const [prev, setPrev] = useState(active);
  const [outgoing, setOutgoing] = useState<string | null>(null);

  // Derive transition state during render: newest target wins, older outgoing
  // wrappers are dropped (hidden) immediately.
  if (prev !== active) {
    setPrev(active);
    setOutgoing(reduce ? null : prev);
  }
  const leaving = reduce ? null : outgoing !== active ? outgoing : null;

  return (
    <div
      className="relative"
      style={{ perspective: 1200, overflowX: leaving ? "clip" : undefined }}
    >
      {tabs.map((t) => {
        const isActive = t.id === active;
        const isLeaving = t.id === leaving;
        const state = isActive ? "active" : isLeaving ? "exit" : "parked";
        return (
          <m.div
            key={t.id}
            data-tab-panel={t.id}
            hidden={!isActive && !isLeaving}
            variants={variants}
            initial={false}
            animate={reduce ? (isActive ? { opacity: 1 } : { opacity: 0 }) : state}
            transition={reduce ? { duration: 0 } : undefined}
            onAnimationComplete={(def) => {
              if (def === "exit") setOutgoing((o) => (o === t.id ? null : o));
            }}
            className={isLeaving ? "pointer-events-none absolute inset-0" : undefined}
            style={{ transformOrigin: "50% 0%", willChange: isLeaving ? "transform, opacity" : undefined }}
          >
            {t.content}
          </m.div>
        );
      })}
    </div>
  );
}
