"use client";

import type { ReactNode } from "react";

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
          <button
            key={t.id}
            onClick={() => onChange(t.id)}
            className={
              "inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-[9px] border px-4 py-2 text-[13px] font-semibold " +
              (active === t.id
                ? "border-(--accent) bg-(--accent) text-(--accent-fg)"
                : "border-(--border) bg-(--card) text-(--fg)")
            }
          >
            {t.label}
          </button>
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
