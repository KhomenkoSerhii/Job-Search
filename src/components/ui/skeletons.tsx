"use client";

import Skeleton from "react-loading-skeleton";
import { useReducedMotion } from "motion/react";

function useAnim() {
  return !useReducedMotion();
}

/** Mirrors an Inbox row: title with a date, company with a salary. */
export function InboxRowSkeletons({ count = 10 }: { count?: number }) {
  const enableAnimation = useAnim();
  const sk = { enableAnimation };
  return (
    <div className="space-y-1.5" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="card-surface px-3 py-2">
          <div className="flex h-5 items-center justify-between gap-3 leading-none">
            <Skeleton {...sk} height={14} width="100%" containerClassName="block w-3/5" />
            <Skeleton {...sk} height={12} width={48} />
          </div>
          <div className="mt-0.5 flex h-4 items-center justify-between gap-3 leading-none">
            <Skeleton {...sk} height={10} width="100%" containerClassName="block w-2/5" />
            <Skeleton {...sk} height={12} width={72} />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Full-width row placeholders (applications list). */
export function RowSkeletons({ count = 3 }: { count?: number }) {
  const enableAnimation = useAnim();
  return (
    <div className="flex flex-col gap-3" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="card-surface p-5">
          <Skeleton enableAnimation={enableAnimation} height={18} width="50%" />
          <Skeleton enableAnimation={enableAnimation} height={14} className="mt-2" />
        </div>
      ))}
    </div>
  );
}

/** Paragraph placeholder. */
export function TextSkeleton({ lines = 6 }: { lines?: number }) {
  const enableAnimation = useAnim();
  return (
    <div aria-hidden="true">
      <Skeleton enableAnimation={enableAnimation} count={lines} height={14} />
    </div>
  );
}

/** Row of stat tiles. */
export function TileSkeletons({ count = 4 }: { count?: number }) {
  const enableAnimation = useAnim();
  return (
    <div className="grid grid-cols-2 gap-3 lg:grid-cols-4" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="card-surface p-4">
          <Skeleton enableAnimation={enableAnimation} height={12} width="50%" />
          <Skeleton enableAnimation={enableAnimation} height={28} width="40%" className="mt-2" />
        </div>
      ))}
    </div>
  );
}

/** Visually hidden live status for screen readers. */
export function LoadingStatus({ children = "Завантаження…" }: { children?: string }) {
  return <p role="status" className="sr-only">{children}</p>;
}
