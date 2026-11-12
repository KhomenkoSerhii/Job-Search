"use client";

import { useRef } from "react";
import { cn } from "@/lib/utils";
import { useTilt } from "./useTilt";

export function TiltCard({
  max,
  lift,
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { max?: number; lift?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useTilt(ref, { max, lift });
  return <div ref={ref} className={cn("card-surface will-change-transform", className)} {...props} />;
}
