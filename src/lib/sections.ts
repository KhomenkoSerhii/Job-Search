// The app's four sections and their sub-views, plus the mapping from URL
// parameters (?tab=<section>&view=<sub>) and from the pre-redesign ?tab= ids.

export const SECTION_IDS = ["inbox", "board", "search", "monitor"] as const;
export type SectionId = (typeof SECTION_IDS)[number];

export const SUB_VIEWS = {
  inbox: ["all", "direct", "startups", "feed"],
  board: ["kanban", "applications"],
  search: ["google", "jobs", "threads"],
  monitor: [],
} as const satisfies Record<SectionId, readonly string[]>;

export interface NavState { section: SectionId; view: string | null; resources: boolean }

const LEGACY: Record<string, { section: SectionId; view: string }> = {
  google: { section: "search", view: "google" },
  jobs: { section: "search", view: "jobs" },
  threads: { section: "search", view: "threads" },
  board: { section: "board", view: "kanban" },
  apply: { section: "board", view: "applications" },
  direct: { section: "inbox", view: "direct" },
  startups: { section: "inbox", view: "startups" },
  feed: { section: "inbox", view: "feed" },
};

const isSection = (value: string | null): value is SectionId => !!value && (SECTION_IDS as readonly string[]).includes(value);

function validView(section: SectionId, view: string | null): string | null {
  const views: readonly string[] = SUB_VIEWS[section];
  if (!views.length) return null;
  return view && views.includes(view) ? view : views[0];
}

export function resolveNav(tab: string | null, view: string | null): NavState {
  if (tab === "resources") return { section: "inbox", view: validView("inbox", null), resources: true };
  if (isSection(tab)) return { section: tab, view: validView(tab, view), resources: false };
  const legacy = tab && Object.hasOwn(LEGACY, tab) ? LEGACY[tab] : undefined;
  if (legacy) return { ...legacy, resources: false };
  return { section: "inbox", view: validView("inbox", null), resources: false };
}

export function navParams(section: SectionId, view: string | null): { tab: string; view: string | null } {
  return { tab: section, view: validView(section, view) };
}
