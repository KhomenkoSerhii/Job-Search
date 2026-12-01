import type { DriveStep } from "driver.js";

export type Translator = (key: string, vars?: Record<string, string | number>) => string;

interface TourStepDef {
  // CSS selector for the anchor element, or null for a centered popover with
  // no highlight (used for the welcome step).
  selector: string | null;
  titleKey: string;
  bodyKey: string;
  side?: "top" | "right" | "bottom" | "left";
  align?: "start" | "center" | "end";
}

// The tour anchors only to permanently visible chrome: the top-level section
// buttons (inbox / board / search / monitor), the header buttons, and the
// language switcher. Sub-view rails are not anchored because some are hidden
// (see Tabs.tsx) and driver.js cannot position a popover against zero-size elements.
const TOUR_STEPS: TourStepDef[] = [
  {
    selector: null,
    titleKey: "tour.welcome.title",
    bodyKey: "tour.welcome.body",
  },
  {
    selector: '[data-tour="lang"]',
    titleKey: "tour.lang.title",
    bodyKey: "tour.lang.body",
    side: "bottom",
    align: "end",
  },
  {
    selector: '[data-tour-tab="inbox"]',
    titleKey: "tour.inbox.title",
    bodyKey: "tour.inbox.body",
    side: "bottom",
    align: "start",
  },
  {
    selector: '[data-tour-tab="board"]',
    titleKey: "tour.board.title",
    bodyKey: "tour.board.body",
    side: "bottom",
    align: "start",
  },
  {
    selector: '[data-tour-tab="search"]',
    titleKey: "tour.search.title",
    bodyKey: "tour.search.body",
    side: "bottom",
    align: "start",
  },
  {
    selector: '[data-tour-tab="monitor"]',
    titleKey: "tour.monitor.title",
    bodyKey: "tour.monitor.body",
    side: "bottom",
    align: "start",
  },
  {
    selector: '[data-tour="resources"]',
    titleKey: "tour.resources.title",
    bodyKey: "tour.resources.body",
    side: "bottom",
    align: "end",
  },
  {
    selector: '[data-tour="settings"]',
    titleKey: "tour.settings.title",
    bodyKey: "tour.settings.body",
    side: "bottom",
    align: "end",
  },
  {
    selector: '[data-tour="feedback"]',
    titleKey: "tour.feedback.title",
    bodyKey: "tour.feedback.body",
    side: "bottom",
    align: "end",
  },
];

// Translated driver.js steps, skipping any anchor that is not in the DOM so a
// future refactor that drops an element shortens the tour instead of breaking
// it. Called client-side only; if there is no document we keep every step.
export function buildSteps(t: Translator): DriveStep[] {
  const present =
    typeof document === "undefined"
      ? TOUR_STEPS
      : TOUR_STEPS.filter((s) => s.selector === null || document.querySelector(s.selector));

  return present.map((s) => ({
    ...(s.selector ? { element: s.selector } : {}),
    popover: {
      title: t(s.titleKey),
      description: t(s.bodyKey),
      ...(s.side ? { side: s.side } : {}),
      ...(s.align ? { align: s.align } : {}),
    },
  }));
}
