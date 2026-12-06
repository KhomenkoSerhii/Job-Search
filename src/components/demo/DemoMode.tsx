"use client";

import { createContext, useContext, useState } from "react";
import { FlaskConical, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";

const DemoModeContext = createContext(false);

export const DEMO_STATUS_KEY = "jobSearchBuilder.demo.status.v1";

export function useDemoMode() {
  return useContext(DemoModeContext);
}

export function DemoModeProvider({ demo, children }: { demo: boolean; children: React.ReactNode }) {
  return <DemoModeContext value={demo}>{children}</DemoModeContext>;
}

/** Persistent, keyboard-accessible reminder that this visit has no side effects. */
export function DemoBanner() {
  const demo = useDemoMode();
  const [leaving, setLeaving] = useState(false);
  if (!demo) return null;

  const leave = async () => {
    setLeaving(true);
    try {
      await fetch("/api/guest", { method: "DELETE" });
    } finally {
      window.location.assign("/login");
    }
  };

  return (
    <aside className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/50 bg-amber-400/12 px-3.5 py-2.5 text-sm shadow-sm" aria-label="Демо-режим">
      <p className="flex items-center gap-2 font-medium text-(--fg)">
        <FlaskConical size={16} aria-hidden />
        Демо-режим <span className="font-normal text-(--muted)">· дані вигадані, зміни й синхронізація вимкнені</span>
      </p>
      <Button size="sm" variant="outline" onClick={() => void leave()} disabled={leaving}>
        <LogOut size={14} aria-hidden /> {leaving ? "Виходимо…" : "Вийти з демо"}
      </Button>
    </aside>
  );
}
