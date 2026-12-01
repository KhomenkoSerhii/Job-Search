"use client";

import Skeleton from "react-loading-skeleton";
import { useReducedMotion } from "motion/react";

function useAnim() {
  return !useReducedMotion();
}

/** Card-shaped placeholders: title line, company line, three chip blocks. */
export function CardSkeletons({ count = 5 }: { count?: number }) {
  const enableAnimation = useAnim();
  return (
    <div className="flex flex-col gap-3" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="card-surface p-4">
          <Skeleton enableAnimation={enableAnimation} height={20} width="60%" />
          <Skeleton enableAnimation={enableAnimation} height={14} width="35%" className="mt-2" />
          <div className="mt-3 flex gap-2">
            {[0, 1, 2].map((c) => (
              <Skeleton key={c} enableAnimation={enableAnimation} height={22} width={72} borderRadius={999} />
            ))}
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
