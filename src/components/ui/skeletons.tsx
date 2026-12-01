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

/**
 * Mirrors a Direct/Startups vacancy card (DirectJobCards): company line with a badge,
 * a two-line title, tech chips, score + location with the work-arrangement pill, and
 * the action row under a divider — in the same 1/2/3-column grid.
 */
export function DirectCardSkeletons({ count = 6 }: { count?: number }) {
  const enableAnimation = useAnim();
  const sk = { enableAnimation };
  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3" aria-hidden="true">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="direct-job-card">
          <div className="direct-job-card-content">
            <div className="flex items-center justify-between gap-3">
              <Skeleton {...sk} width={120} height={14} />
              <Skeleton {...sk} width={72} height={22} borderRadius={6} />
            </div>
            <div className="mt-3">
              <Skeleton {...sk} height={24} width="88%" />
              <Skeleton {...sk} height={24} width="56%" className="mt-1" />
            </div>
            <div className="mt-5 flex flex-wrap gap-1.5">
              {[64, 84, 56, 72].map((w) => (
                <Skeleton key={w} {...sk} width={w} height={24} borderRadius={999} />
              ))}
            </div>
            <div className="mt-auto pt-8">
              <div className="flex items-end justify-between gap-3">
                <div className="space-y-2">
                  <Skeleton {...sk} width={150} height={14} />
                  <Skeleton {...sk} width={190} height={14} />
                </div>
                <Skeleton {...sk} width={64} height={24} borderRadius={999} />
              </div>
              <div className="mt-5 flex gap-2 border-t border-(--border)/60 pt-4">
                <Skeleton {...sk} width={124} height={32} borderRadius={8} />
                <Skeleton {...sk} width={136} height={32} borderRadius={8} />
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
}

/** The Direct/Startups filter row: search input plus a few checkbox labels. */
export function FilterRowSkeleton({ checks = 4 }: { checks?: number }) {
  const enableAnimation = useAnim();
  return (
    <div className="flex flex-wrap items-center gap-4" aria-hidden="true">
      <Skeleton enableAnimation={enableAnimation} height={36} borderRadius={8} containerClassName="block min-w-60 flex-1" />
      {Array.from({ length: checks }, (_, i) => (
        <Skeleton key={i} enableAnimation={enableAnimation} width={110} height={16} />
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
