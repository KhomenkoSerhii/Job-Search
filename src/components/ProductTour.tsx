"use client";

import { useCallback, useEffect, useRef } from "react";
import { CircleQuestionMark } from "lucide-react";
import type { Config, Driver } from "driver.js";
// driver.css is imported from globals.css so the theme overrides there load
// after it — see the note at the top of that file.
import { useI18n } from "@/hooks/useI18n";
import { loadJSON, saveJSON } from "@/hooks/useLocalStorage";
import { Button } from "@/components/ui/button";
import { buildSteps } from "@/lib/tour/steps";

const KEY_TOUR = "jobSearchBuilder.tour.v1";

interface TourState {
  completed?: boolean;
}

type PopoverDom = Parameters<NonNullable<Config["onPopoverRender"]>>[0];

// Replaces driver.js's "1 of 8" progress text with a rail of dots where the
// current step stretches into an accent pill. The tour is a real sequence, so
// position is worth showing rather than counting. The original text is kept as
// a visually hidden label so screen readers still announce the step number.
function renderStepRail(popover: PopoverDom, total: number, current: number) {
  if (total < 2) {
    popover.progress.textContent = "";
    return;
  }

  const label = popover.progress.textContent ?? "";
  popover.progress.replaceChildren();

  const srLabel = document.createElement("span");
  srLabel.className = "driver-progress-label";
  srLabel.textContent = label;
  popover.progress.appendChild(srLabel);

  const rail = document.createElement("span");
  rail.className = "driver-step-rail";
  rail.setAttribute("aria-hidden", "true");
  for (let i = 1; i <= total; i += 1) {
    const dot = document.createElement("span");
    dot.className =
      i === current ? "driver-step is-current" : i < current ? "driver-step is-done" : "driver-step";
    rail.appendChild(dot);
  }
  popover.progress.appendChild(rail);
}

// driver.js focuses the first focusable child right after this hook returns,
// which is the close button: that leaves a focus ring on "×" on every step and
// makes Enter dismiss the tour. Deferring by a frame lets us win, putting focus
// on the primary action so the ring reads as intentional and Enter advances.
function focusPrimaryAction(popover: PopoverDom) {
  requestAnimationFrame(() => popover.nextButton?.focus());
}

const decoratePopover: NonNullable<Config["onPopoverRender"]> = (popover, { config, state }) => {
  renderStepRail(popover, config.steps?.length ?? 0, (state.activeIndex ?? 0) + 1);
  focusPrimaryAction(popover);
};

// Interactive product tour (driver.js), plus the header button that replays it.
// Owns everything tour-related so page.tsx only has to render <ProductTour />.
export function ProductTour() {
  const { t } = useI18n();
  const driverRef = useRef<Driver | null>(null);
  const mountedRef = useRef(true);

  // The driver instance is built on demand from the *current* translator, but
  // `start` must stay referentially stable so the auto-start effect below fires
  // exactly once. Hence the translator is read through a ref, kept fresh here.
  // Declared before the auto-start effect so it commits first on every render.
  const tRef = useRef(t);
  useEffect(() => {
    tRef.current = t;
  }, [t]);

  const start = useCallback(async () => {
    const translate = tRef.current;
    const steps = buildSteps(translate);
    if (steps.length === 0) return;

    // driver.js is only needed while the tour runs (first visit or the replay
    // button), so it is fetched on demand instead of shipping in the main bundle.
    const { driver } = await import("driver.js");
    if (!mountedRef.current) return;
    // Destroy after the await so a double click can't leave two tours open.
    driverRef.current?.destroy();
    const instance = driver({
      steps,
      showProgress: true,
      progressText: translate("tour.progress"),
      nextBtnText: translate("tour.next"),
      prevBtnText: translate("tour.prev"),
      doneBtnText: translate("tour.done"),
      // Stage geometry tuned to the app's own radii and spacing so the cut-out
      // reads as part of the UI rather than a generic spotlight.
      stagePadding: 6,
      stageRadius: 12,
      popoverOffset: 12,
      overlayColor: "#0b0d13",
      overlayOpacity: 0.62,
      smoothScroll: true,
      // A stray overlay click should not end the tour for good (we persist
      // completion on close), so it advances instead of closing.
      overlayClickBehavior: "nextStep",
      onPopoverRender: decoratePopover,
      // Dismissing counts as completing: the tour is informational, so someone
      // who closes it early should not be ambushed by it again next visit.
      // Saved here rather than in onDestroyed, which driver.js skips while the
      // first step is still animating in (an Escape in the first ~400 ms).
      // This hook runs for every close by the user (Escape, ×, the last
      // button), not for destroy() on unmount, and must finish the close itself.
      onDestroyStarted: () => {
        saveJSON<TourState>(KEY_TOUR, { completed: true });
        instance.destroy();
      },
    });

    driverRef.current = instance;
    instance.drive();
  }, []);

  // Auto-start on the first visit only.
  //
  // Deferred by a macrotask on purpose: I18nProvider resolves the real language
  // in its own effect, and child effects run *before* parent effects in React,
  // so starting synchronously here would show an English-locale user the whole
  // tour in Ukrainian. By the time the timeout fires, the language has settled
  // and tRef.current is the correct translator.
  useEffect(() => {
    if (loadJSON<TourState>(KEY_TOUR, {}).completed) return;
    const id = window.setTimeout(start, 0);
    return () => window.clearTimeout(id);
  }, [start]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      driverRef.current?.destroy();
      driverRef.current = null;
    };
  }, []);

  return (
    <Button
      variant="outline"
      size="icon"
      onClick={start}
      title={t("tour.start")}
      aria-label={t("tour.start")}
      className="rounded-full"
    >
      <CircleQuestionMark size={15} className="inline shrink-0" />
    </Button>
  );
}
