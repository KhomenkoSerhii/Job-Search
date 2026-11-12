"use client";

import { useEffect } from "react";

export function useTilt<T extends HTMLElement>(
  ref: React.RefObject<T | null>,
  opts: { max?: number; lift?: number } = {},
): void {
  const { max = 8, lift = 14 } = opts;
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof window === "undefined" || !window.matchMedia) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;

    const ease = "transform .35s cubic-bezier(.2,.8,.2,1)";
    let timer: ReturnType<typeof setTimeout> | undefined;
    const settle = () => {
      clearTimeout(timer);
      el.style.transition = "";
      el.style.willChange = "";
    };
    const onMove = (e: PointerEvent) => {
      clearTimeout(timer);
      el.style.willChange = "transform";
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return;
      const px = (e.clientX - r.left) / r.width - 0.5;
      const py = (e.clientY - r.top) / r.height - 0.5;
      el.style.transition = "transform .08s linear";
      el.style.transform = `perspective(700px) rotateX(${(-py * 2 * max).toFixed(2)}deg) rotateY(${(px * 2 * max).toFixed(2)}deg) translateZ(${lift}px)`;
    };
    const onLeave = () => {
      el.style.transition = ease;
      el.style.transform = "";
      clearTimeout(timer);
      timer = setTimeout(settle, 450);
    };
    const onEnd = (e: TransitionEvent) => {
      if (e.target === el && e.propertyName === "transform" && !el.style.transform) settle();
    };
    const onEnter = () => {
      clearTimeout(timer);
      el.style.willChange = "transform";
    };
    el.addEventListener("pointerenter", onEnter);
    el.addEventListener("pointermove", onMove);
    el.addEventListener("pointerleave", onLeave);
    el.addEventListener("transitionend", onEnd);
    return () => {
      el.removeEventListener("pointermove", onMove);
      el.removeEventListener("pointerleave", onLeave);
      el.removeEventListener("pointerenter", onEnter);
      el.removeEventListener("transitionend", onEnd);
      clearTimeout(timer);
      el.style.willChange = "";
      el.style.transform = "";
      el.style.transition = "";
    };
  }, [ref, max, lift]);
}
