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
    filter: "none",
    z: 0,
    rotateX: 0,
    transition: { duration: DURATION, ease: EASE },
  },
  // Outgoing: recede into the screen.
  exit: {
    opacity: 0,
    filter: "blur(4px)",
    z: -260,
    rotateX: 18,
    transition: { duration: DURATION, ease: EASE },
  },
  // Parked (hidden) pose = the incoming start pose, applied instantly.
  parked: {
    opacity: 0,
    filter: "none",
    z: 220,
    rotateX: -10,
    transition: { duration: 0 },
  },
};

/**
 * Renders every tab (state is preserved) and plays a depth transition between
 * them. Inactive tabs are `hidden` once their exit animation finishes; the
 * outgoing tab is overlaid absolutely so page height follows the incoming tab.
 */
function TabPanel({
  tab,
  state,
  reduce,
  onExitDone,
  onEnterDone,
}: {
  tab: TabDef;
  state: "active" | "exit" | "parked";
  reduce: boolean;
  onExitDone: () => void;
  onEnterDone: () => void;
}) {
  const leaving = state === "exit";
  return (
    <m.div
      data-tab-panel={tab.id}
      hidden={state === "parked"}
      inert={leaving}
      aria-hidden={leaving ? true : undefined}
      variants={variants}
      initial={false}
      animate={reduce ? { opacity: state === "active" ? 1 : 0 } : state}
      transition={reduce ? { duration: 0 } : undefined}
      onAnimationComplete={(def) => {
        if (def === "exit") onExitDone();
        else if (def === "active") onEnterDone();
      }}
      className={leaving ? "pointer-events-none absolute inset-0" : undefined}
      style={{ transformOrigin: "50% 0%" }}
    >
      {tab.content}
    </m.div>
  );
}

export function TabStage({ tabs, active }: { tabs: TabDef[]; active: string }) {
  const reduce = !!useReducedMotion();
  const [prev, setPrev] = useState(active);
  const [outgoing, setOutgoing] = useState<string | null>(null);
  const [entering, setEntering] = useState(false);

  // Derive transition state during render: newest target wins, older outgoing
  // wrappers are dropped (hidden) immediately.
  if (prev !== active) {
    setPrev(active);
    // A previous id with no panel has nothing to animate out: skip the stage.
    const animate = !reduce && tabs.some((t) => t.id === prev);
    setOutgoing(animate ? prev : null);
    setEntering(animate);
  }
  const leaving = reduce ? null : outgoing !== active ? outgoing : null;
  const settled = !leaving && !entering;

  return (
    <div
      className="relative"
      style={{ perspective: settled ? undefined : 1200, overflowX: leaving ? "clip" : undefined }}
    >
      {tabs.map((t) => (
        <TabPanel
          key={t.id}
          tab={t}
          state={t.id === active ? "active" : t.id === leaving ? "exit" : "parked"}
          reduce={reduce}
          onExitDone={() => setOutgoing((o) => (o === t.id ? null : o))}
          onEnterDone={() => t.id === active && setEntering(false)}
        />
      ))}
    </div>
  );
}
