"use client";

import { createPortal } from "react-dom";
import { useMemo, useRef, useState, useSyncExternalStore, type ComponentType } from "react";
import {
  DndContext,
  PointerSensor,
  useSensor,
  useSensors,
  useDraggable,
  useDroppable,
  DragOverlay,
  type DragStartEvent,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  Star,
  Send,
  Phone,
  Mic,
  Trophy,
  XCircle,
  Plus,
  StickyNote,
  Pencil,
  type LucideProps,
} from "lucide-react";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import { useI18n } from "@/hooks/useI18n";
import { JobModal } from "@/components/JobModal";
import { Button } from "@/components/ui/button";
import { Panel, PanelFooter } from "@/components/layout/Panel";
import { StatTiles } from "@/components/layout/StatTiles";
import { TiltCard } from "@/components/layout/TiltCard";
import type { JobStatus, JobStatusEntry, StatusMap } from "@/lib/types";

// Same localStorage key JobsTab.tsx uses for statuses — kept as a literal
// string here to avoid a cross-component import; the shared useLocalStorage
// pub/sub means this tab live-updates on JobsTab writes and vice-versa.
const KEY_STATUS = "jobSearchBuilder.status.v1";

const COLUMN_ICONS: Record<JobStatus, ComponentType<LucideProps>> = {
  star: Star,
  hidden: Star,
  applied: Send,
  screening: Phone,
  interview: Mic,
  offer: Trophy,
  rejected: XCircle,
};

const COLUMNS: { status: JobStatus; labelKey: string }[] = [
  { status: "star", labelKey: "board.col.star" },
  { status: "applied", labelKey: "board.col.applied" },
  { status: "screening", labelKey: "board.col.screening" },
  { status: "interview", labelKey: "board.col.interview" },
  { status: "offer", labelKey: "board.col.offer" },
  { status: "rejected", labelKey: "board.col.rejected" },
];

function fmtRelative(ts: number, locale: string): string {
  return new Date(ts).toLocaleDateString(locale);
}

// ISO week start (Monday 00:00 local time) — matches the digest's "this
// week" framing used elsewhere in the app.
function startOfIsoWeek(d: Date): number {
  const day = (d.getDay() + 6) % 7; // Mon=0 … Sun=6
  const start = new Date(d);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - day);
  return start.getTime();
}

function AnalyticsStrip({ statusMap }: { statusMap: StatusMap }) {
  const { t } = useI18n();
  const entries = useMemo(() => Object.values(statusMap), [statusMap]);

  const stats = useMemo(() => {
    const total = entries.filter((e) => e.status !== "hidden").length;
    const weekStart = startOfIsoWeek(new Date());
    const appliedThisWeek = entries.filter(
      (e) => e.status === "applied" && e.ts >= weekStart,
    ).length;

    // Each entry only carries its *current* status, so the funnel is
    // reconstructed as cumulative counts: reaching a later stage implies the
    // earlier ones were passed. `rejected` counts toward "ever applied" but
    // its earlier stage is unknown, so it's excluded from the later stages.
    const counts: Record<JobStatus, number> = {
      star: 0,
      hidden: 0,
      applied: 0,
      screening: 0,
      interview: 0,
      offer: 0,
      rejected: 0,
    };
    entries.forEach((e) => {
      counts[e.status] += 1;
    });
    const totalApplied =
      counts.applied +
      counts.screening +
      counts.interview +
      counts.offer +
      counts.rejected;
    const reachedScreening = counts.screening + counts.interview + counts.offer;
    const reachedInterview = counts.interview + counts.offer;
    const reachedOffer = counts.offer;

    const pct = (num: number, den: number) =>
      den > 0 ? Math.round((num / den) * 100) : null;

    return {
      total,
      appliedThisWeek,
      pctScreening: pct(reachedScreening, totalApplied),
      pctInterview: pct(reachedInterview, totalApplied),
      pctOffer: pct(reachedOffer, totalApplied),
    };
  }, [entries]);

  const fmtPct = (p: number | null) => (p === null ? "—" : `${p}%`);

  return (
    <StatTiles
      className="mb-3 sm:grid-cols-5"
      items={[
        { label: t("board.tile.total"), value: stats.total },
        {
          label: t("board.tile.appliedWeek"),
          value: stats.appliedThisWeek,
          tone: "accent",
        },
        { label: t("board.tile.screening"), value: fmtPct(stats.pctScreening) },
        { label: t("board.tile.interview"), value: fmtPct(stats.pctInterview) },
        {
          label: t("board.tile.offer"),
          value: fmtPct(stats.pctOffer),
          tone: "ok",
        },
      ]}
    />
  );
}

function CardBody({
  entry,
  label,
  locale,
  tilt,
  className = "",
}: {
  entry: JobStatusEntry;
  label: string;
  locale: string;
  tilt: boolean;
  className?: string;
}) {
  return (
    <TiltCard
      max={tilt ? undefined : 0}
      lift={tilt ? undefined : 0}
      className={"px-3 py-3 sm:py-2.5 " + className}
    >
      <div className="inline-flex flex-wrap items-center gap-1 font-semibold text-(--fg) wrap-break-word">
        {label}
        {entry.note ? (
          <StickyNote size={12} className="inline shrink-0" />
        ) : null}
        {entry.manual ? (
          <span title="manual" className="inline-flex items-center">
            <Pencil size={12} className="inline shrink-0" />
          </span>
        ) : null}
      </div>
      {entry.company ? (
        <div className="text-xs text-(--muted)">{entry.company}</div>
      ) : null}
      <div className="mt-1 text-[11px] text-(--muted)">
        {fmtRelative(entry.ts, locale)}
      </div>
    </TiltCard>
  );
}

function BoardCard({
  urlKey,
  entry,
  locale,
  wasDraggedRef,
  onOpen,
}: {
  urlKey: string;
  entry: JobStatusEntry;
  locale: string;
  wasDraggedRef: React.RefObject<boolean>;
  onOpen: (urlKey: string) => void;
}) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: urlKey,
  });

  const label = entry.title || entry.url || urlKey;

  return (
    <div
      ref={setNodeRef}
      {...listeners}
      {...attributes}
      onClick={() => {
        // A completed drag can still trigger a click right after pointerup,
        // before React re-renders isDragging back to false — a ref set
        // synchronously in onDragStart/onDragEnd is the reliable guard so a
        // drag never opens the modal.
        if (isDragging || wasDraggedRef.current) return;
        onOpen(urlKey);
      }}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          if (!isDragging && !wasDraggedRef.current) onOpen(urlKey);
        }
      }}
      className={
        "block cursor-grab touch-none rounded-[12px] text-[13px] no-underline " +
        (isDragging ? "cursor-grabbing opacity-60" : "")
      }
    >
      <CardBody
        entry={entry}
        label={label}
        locale={locale}
        tilt={!isDragging}
      />
    </div>
  );
}

function BoardColumn({
  status,
  labelKey,
  cards,
  locale,
  wasDraggedRef,
  onOpen,
  onAdd,
}: {
  status: JobStatus;
  labelKey: string;
  cards: [string, JobStatusEntry][];
  locale: string;
  wasDraggedRef: React.RefObject<boolean>;
  onOpen: (urlKey: string) => void;
  onAdd: (status: JobStatus) => void;
}) {
  const { t } = useI18n();
  const { setNodeRef, isOver } = useDroppable({ id: status });
  const ColumnIcon = COLUMN_ICONS[status];

  return (
    <div
      ref={setNodeRef}
      className={
        "panel backdrop-blur-none flex min-w-[280px] shrink-0 snap-start flex-1 flex-col rounded-[14px] p-2.5 " +
        (isOver ? "outline-2 -outline-offset-2 outline-(--accent)" : "")
      }
    >
      <h3 className="mb-2.5 flex items-center justify-between px-1 text-[13px] font-semibold tracking-wide text-(--muted) uppercase">
        <span className="inline-flex items-center gap-1.5">
          <ColumnIcon size={13} className="inline shrink-0" /> {t(labelKey)}
        </span>
        <span className="rounded-full bg-(--chip) px-1.5 py-0.5 text-[11px] font-bold text-(--fg) normal-case">
          {cards.length}
        </span>
      </h3>
      <div className="flex min-h-[60px] flex-col gap-2">
        {cards.length === 0 ? (
          <div className="px-1 text-xs text-(--muted)">
            {t("board.emptyColumn")}
          </div>
        ) : (
          cards.map(([urlKey, entry]) => (
            <BoardCard
              key={urlKey}
              urlKey={urlKey}
              entry={entry}
              locale={locale}
              wasDraggedRef={wasDraggedRef}
              onOpen={onOpen}
            />
          ))
        )}
        <Button
          variant="outline"
          size="sm"
          onClick={() => onAdd(status)}
          className="mt-1 border-dashed bg-transparent text-xs text-(--muted)"
        >
          <Plus size={13} className="inline shrink-0" /> {t("board.addJob")}
        </Button>
      </div>
    </div>
  );
}

export function BoardTab() {
  const { t, lang } = useI18n();
  const locale = lang === "uk" ? "uk" : "en-GB";
  const [statusMap, setStatusMap] = useLocalStorage<StatusMap>(KEY_STATUS, {});
  const wasDraggedRef = useRef(false);
  const [modalState, setModalState] = useState<
    | { mode: "create"; status: JobStatus }
    | { mode: "edit"; urlKey: string }
    | null
  >(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
  );

  const entries = useMemo(() => Object.entries(statusMap), [statusMap]);

  const byColumn = useMemo(() => {
    const grouped: Record<JobStatus, [string, JobStatusEntry][]> = {
      star: [],
      hidden: [],
      applied: [],
      screening: [],
      interview: [],
      offer: [],
      rejected: [],
    };
    entries.forEach(([url, entry]) => {
      if (entry.status === "hidden") return;
      grouped[entry.status]?.push([url, entry]);
    });
    (Object.keys(grouped) as JobStatus[]).forEach((status) => {
      grouped[status].sort((a, b) => b[1].ts - a[1].ts);
    });
    return grouped;
  }, [entries]);

  const totalVisible = useMemo(
    () => COLUMNS.reduce((sum, c) => sum + byColumn[c.status].length, 0),
    [byColumn],
  );

  // false on the server and during hydration, true afterwards: the overlay
  // portals into document.body, which must not be read during render.
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const [activeId, setActiveId] = useState<string | null>(null);
  const activeEntry = activeId ? statusMap[activeId] : undefined;

  const handleDragStart = (e: DragStartEvent) => {
    setActiveId(e.active.id as string);
    wasDraggedRef.current = true;
  };

  const handleDragEnd = (e: DragEndEvent) => {
    setActiveId(null);
    // Reset after the click that follows pointerup has had a chance to see
    // the ref still set to true — see BoardCard's onClick guard.
    setTimeout(() => {
      wasDraggedRef.current = false;
    }, 0);
    const { active, over } = e;
    if (!over) return;
    const nextStatus = over.id as JobStatus;
    const urlKey = active.id as string;
    if (!COLUMNS.some((c) => c.status === nextStatus)) return;
    setStatusMap((prev) => {
      const cur = prev[urlKey];
      if (!cur || cur.status === nextStatus) return prev;
      return {
        ...prev,
        [urlKey]: {
          ...cur,
          status: nextStatus,
          ts: Date.now(),
        },
      };
    });
  };

  const handleOpen = (urlKey: string) =>
    setModalState({ mode: "edit", urlKey });
  const handleAdd = (status: JobStatus) =>
    setModalState({ mode: "create", status });

  const editingUrlKey = modalState?.mode === "edit" ? modalState.urlKey : null;
  const editingEntry = editingUrlKey
    ? (statusMap[editingUrlKey] ?? null)
    : null;
  const createStatus =
    modalState?.mode === "create" ? modalState.status : "star";

  return (
    <div>
      <AnalyticsStrip statusMap={statusMap} />
      <Panel
        title={t("tabs.board")}
        count={totalVisible}
        footer={
          <PanelFooter
            end={
              <Button onClick={() => handleAdd("star")}>
                <Plus size={14} className="inline shrink-0" />{" "}
                {t("board.addJob")}
              </Button>
            }
          />
        }
      >
        {totalVisible === 0 ? (
          <div className="text-center text-sm text-(--muted)">
            {t("board.empty")}
          </div>
        ) : (
          <DndContext
            sensors={sensors}
            onDragStart={handleDragStart}
            onDragEnd={handleDragEnd}
            onDragCancel={() => {
              setActiveId(null);
              setTimeout(() => {
                wasDraggedRef.current = false;
              }, 0);
            }}
          >
            <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2">
              {COLUMNS.map((c) => (
                <BoardColumn
                  key={c.status}
                  status={c.status}
                  labelKey={c.labelKey}
                  cards={byColumn[c.status]}
                  locale={locale}
                  wasDraggedRef={wasDraggedRef}
                  onOpen={handleOpen}
                  onAdd={handleAdd}
                />
              ))}
            </div>
            {/* Portaled to <body>: the outer Panel's backdrop-filter would
                otherwise become the containing block for the overlay's
                position:fixed and clip/offset it. */}
            {mounted && createPortal(
              <DragOverlay>
                {activeId && activeEntry ? (
                  <div className="pointer-events-none cursor-grabbing rounded-[12px] text-[13px] shadow-2xl">
                    <CardBody
                      entry={activeEntry}
                      label={activeEntry.title || activeEntry.url || activeId}
                      locale={locale}
                      tilt={false}
                      className="scale-[1.03]"
                    />
                  </div>
                ) : null}
              </DragOverlay>,
              document.body,
            )}
          </DndContext>
        )}
      </Panel>
      {modalState ? (
        <JobModal
          urlKey={editingUrlKey}
          entry={editingEntry}
          defaultStatus={createStatus}
          statusMap={statusMap}
          onChange={setStatusMap}
          onClose={() => setModalState(null)}
        />
      ) : null}
    </div>
  );
}
