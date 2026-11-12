"use client";

import { useId, useState } from "react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { ChevronDown } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { useI18n } from "@/hooks/useI18n";
import { cn } from "@/lib/utils";

export function Panel({
  title,
  headingLevel = 2,
  icon,
  count,
  collapsible = false,
  defaultOpen = true,
  open: openProp,
  onOpenChange,
  footer,
  stickyFooter = false,
  className,
  bodyClassName,
  children,
  id,
  "data-tour": dataTour,
}: {
  title: React.ReactNode;
  headingLevel?: 2 | 3;
  icon?: React.ReactNode;
  count?: number | string;
  collapsible?: boolean;
  defaultOpen?: boolean;
  open?: boolean;
  onOpenChange?: (o: boolean) => void;
  footer?: React.ReactNode;
  stickyFooter?: boolean;
  className?: string;
  bodyClassName?: string;
  children: React.ReactNode;
  "data-tour"?: string;
  id?: string;
}) {
  const { t } = useI18n();
  const autoId = useId();
  const titleId = id ? `${id}-title` : `panel-title-${autoId}`;
  const toggleId = id ? `${id}-toggle` : `panel-toggle-${autoId}`;
  const Heading = headingLevel === 3 ? "h3" : "h2";
  const bodyId = id ? `${id}-body` : `panel-body-${autoId}`;
  const [inner, setInner] = useState(defaultOpen);
  const open = openProp ?? inner;
  const toggle = () => {
    const next = !open;
    if (openProp === undefined) setInner(next);
    onOpenChange?.(next);
  };

  const body = <div id={bodyId} className={cn("p-4", bodyClassName)}>{children}</div>;

  return (
    <section id={id} data-tour={dataTour} className={cn("panel overflow-clip", className)}>
      <header className="flex items-center gap-2 px-4 pt-3">
        {icon ? <span className="text-muted-foreground inline-flex">{icon}</span> : null}
        <Heading id={titleId} className="text-[13px] font-semibold uppercase tracking-wide text-muted-foreground">{title}</Heading>
        {count !== undefined ? <Badge variant="muted">{count}</Badge> : null}
        {collapsible ? (
          <button
            type="button"
            aria-expanded={open}
            aria-controls={bodyId}
            id={toggleId}
            aria-labelledby={`${toggleId} ${titleId}`}
            aria-label={open ? t("panel.collapse") : t("panel.expand")}
            onClick={toggle}
            className="ml-auto inline-flex size-7 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]"
          >
            <ChevronDown size={16} className={cn("transition-transform", open ? "" : "-rotate-90")} />
          </button>
        ) : null}
      </header>
      {collapsible ? (
        <AnimatePresence initial={false}>
          {open ? (
            <m.div
              key="body"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.25, ease: [0.2, 0.8, 0.2, 1] }}
              style={{ overflow: "hidden" }}
            >
              {body}
            </m.div>
          ) : null}
        </AnimatePresence>
      ) : (
        body
      )}
      {footer ? (
        <div
          className={cn(
            stickyFooter && "sticky bottom-3 z-5 px-4 pb-3 pt-4 backdrop-blur-md",
            !stickyFooter && "px-4 pb-3",
          )}
          style={
            stickyFooter
              ? {
                  background:
                    "linear-gradient(to bottom, transparent, color-mix(in srgb, var(--panel) 92%, transparent) 40%)",
                }
              : undefined
          }
        >
          {footer}
        </div>
      ) : null}
    </section>
  );
}

export function PanelFooter({ start, end, className }: { start?: React.ReactNode; end?: React.ReactNode; className?: string }) {
  return (
    <div
      className={cn("flex flex-wrap items-center justify-between gap-2 border-t border-dashed pt-3", className)}
      style={{ borderColor: "var(--border)" }}
    >
      <div className="flex flex-wrap items-center gap-2">{start}</div>
      <div className="flex flex-wrap items-center gap-2">{end}</div>
    </div>
  );
}
