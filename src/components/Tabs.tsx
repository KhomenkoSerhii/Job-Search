"use client";

import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

export interface TabDef {
  id: string;
  label: ReactNode;
  content: ReactNode;
}

export function Tabs({
  tabs,
  active,
  onChange,
}: {
  tabs: TabDef[];
  active: string;
  onChange: (id: string) => void;
}) {
  return (
    <div>
      <div className="mb-4.5 flex flex-nowrap gap-2 overflow-x-auto whitespace-nowrap">
        {tabs.map((t) => (
          <Button
            key={t.id}
            data-tour-tab={t.id}
            variant={active === t.id ? "default" : "outline"}
            onClick={() => onChange(t.id)}
            // Active tab uses the navigation teal (--accent-2), separate from
            // the brand accent of action buttons. className overrides bg-primary via twMerge.
            className={
              active === t.id
                ? "border-(--accent-2) bg-(--accent-2) text-(--accent-2-fg) hover:bg-(--accent-2)/90"
                : undefined
            }
          >
            {t.label}
          </Button>
        ))}
      </div>
      {tabs.map((t) => (
        <div key={t.id} hidden={active !== t.id}>
          {t.content}
        </div>
      ))}
    </div>
  );
}
