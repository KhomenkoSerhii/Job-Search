import type { ReactNode } from "react";

export interface TabDef {
  id: string;
  label: ReactNode;
  content: ReactNode;
}

/**
 * Renders every tab (state is preserved); only the active one is visible.
 * Switching is instant: inactive panels are simply `hidden`.
 */
export function TabStage({ tabs, active }: { tabs: TabDef[]; active: string }) {
  return (
    <div className="relative">
      {tabs.map((t) => (
        <div key={t.id} data-tab-panel={t.id} hidden={t.id !== active}>
          {t.content}
        </div>
      ))}
    </div>
  );
}
