"use client";

import type { ReactNode } from "react";
import { Check, Minus } from "lucide-react";
import type { SettingsStatus } from "@/lib/types";

// api/settings/route.ts extends the GET/POST response inline with `digest`
// without touching types.ts (per SPEC-phase8 A1) — mirror that shape here.
export type SettingsStatusWithDigest = SettingsStatus & {
  digest?: { keywords: string | null; regions: string | null; companies?: string | null };
  digestPaused?: boolean;
};

// Prefixes a confirmation with a Check icon, used at every "saved / sent /
// imported" success message.
export function SuccessMsg({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <Check size={13} className="inline shrink-0" /> {children}
    </span>
  );
}

export function StatusRow({ label, ok }: { label: string; ok: boolean }) {
  return (
    <div className="flex items-center justify-between border-b border-(--border) py-1.5 text-[13px] last:border-b-0">
      <span className="text-(--muted)">{label}</span>
      <span className={"inline-flex items-center " + (ok ? "text-(--ok)" : "text-(--muted)")}>
        {ok ? (
          <Check size={14} className="inline shrink-0" />
        ) : (
          <Minus size={14} className="inline shrink-0" />
        )}
      </span>
    </div>
  );
}

export function SectionHeading({ children }: { children: ReactNode }) {
  return (
    <h3 className="mb-2 text-[13px] font-semibold tracking-wide text-(--muted) uppercase">
      {children}
    </h3>
  );
}
