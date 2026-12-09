"use client";

import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { Eye, LogOut } from "lucide-react";
import { Button } from "@/components/ui/button";

// Guest mode: 10 minutes of the real vacancies, read only (src/lib/direct/guest.ts). The server
// decides; this only shows it and hides the actions a guest may not take.
const DemoModeContext = createContext<{ demo: boolean; until: number | null }>({ demo: false, until: null });

/** The guest's Board lives only in the guest's browser, apart from the owner's. */
export const DEMO_STATUS_KEY = "jobSearchBuilder.demo.status.v1";

export function useDemoMode() {
  return useContext(DemoModeContext).demo;
}

export function DemoModeProvider({ demo, until = null, children }: { demo: boolean; until?: number | null; children: React.ReactNode }) {
  return <DemoModeContext value={{ demo, until }}>{children}</DemoModeContext>;
}

const clock = (ms: number) => {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
};

/** Persistent, keyboard-accessible reminder of the guest mode, with the time left and an exit. */
export function DemoBanner() {
  const { demo, until } = useContext(DemoModeContext);
  const [leaving, setLeaving] = useState(false);
  const [now, setNow] = useState<number | null>(null);

  const leave = useCallback(async (expired: boolean) => {
    setLeaving(true);
    try {
      await fetch("/api/guest", { method: "DELETE" });
    } finally {
      window.location.assign(expired ? "/login?guest=expired" : "/login");
    }
  }, []);

  useEffect(() => {
    if (!demo || until === null) return;
    const tick = () => {
      const t = Date.now();
      setNow(t);
      if (t >= until) void leave(true);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [demo, until, leave]);

  if (!demo) return null;
  // Rendered on the server without the clock (no hydration mismatch); the client fills it in.
  const left = until !== null && now !== null ? clock(until - now) : null;

  return (
    <aside className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/50 bg-amber-400/12 px-3.5 py-2.5 text-sm shadow-sm" aria-label="Гостьовий режим">
      <p className="flex items-center gap-2 font-medium text-(--fg)">
        <Eye size={16} aria-hidden />
        Гостьовий режим <span className="font-normal text-(--muted)">· справжні вакансії, лише перегляд{left ? <> · залишилось <span className="font-mono tabular-nums">{left}</span></> : null}</span>
      </p>
      <Button size="sm" variant="outline" onClick={() => void leave(false)} disabled={leaving}>
        <LogOut size={14} aria-hidden /> {leaving ? "Виходимо…" : "Вийти"}
      </Button>
    </aside>
  );
}
