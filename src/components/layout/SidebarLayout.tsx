import type { ReactNode } from "react";

/** Classes for the Panel used as the sticky left sidebar (pass to <Panel>). */
export const SIDEBAR_PANEL_CLASS =
  "lg:sticky lg:top-4 lg:flex lg:max-h-[calc(100vh-2rem)] lg:flex-col";
export const SIDEBAR_BODY_CLASS = "lg:min-h-0 lg:flex-1 lg:overflow-y-auto";

/** Sticky 360px left sidebar at lg, stacked on top below lg; children go in the right column. */
export function SidebarLayout({ sidebar, children }: { sidebar: ReactNode; children: ReactNode }) {
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
      {sidebar}
      {children}
    </div>
  );
}
