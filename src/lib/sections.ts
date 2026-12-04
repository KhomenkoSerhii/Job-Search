// The app's four sections and their sub-views, plus the mapping from URL
// parameters (?tab=<section>&view=<sub>) and from the pre-redesign ?tab= ids.

export const SECTION_IDS = ["inbox", "search", "board", "monitor"] as const;
export type SectionId = (typeof SECTION_IDS)[number];

export const SUB_VIEWS = {
  // The Inbox renders its own segment chips; the others are sub-tabs.
  inbox: ["matches", "engineering", "startups"],
  search: ["google", "jobs", "threads"],
  // The Board is the kanban alone.
  board: [],
  monitor: [],
} as const satisfies Record<SectionId, readonly string[]>;

export interface NavState { section: SectionId; view: string | null; resources: boolean }

const LEGACY: Record<string, { section: SectionId; view: string | null }> = {
  google: { section: "search", view: "google" },
  jobs: { section: "search", view: "jobs" },
  threads: { section: "search", view: "threads" },
  board: { section: "board", view: null },
  // The applications list was removed; its old links open the Board.
  apply: { section: "board", view: null },
  direct: { section: "inbox", view: "matches" },
  startups: { section: "inbox", view: "startups" },
  feed: { section: "inbox", view: "engineering" },
};

// Inbox sub-tabs from before the unified list, in saved state and old links.
const LEGACY_VIEWS: Record<string, string> = { all: "matches", direct: "matches", feed: "engineering" };

const isSection = (value: string | null): value is SectionId => !!value && (SECTION_IDS as readonly string[]).includes(value);

function validView(section: SectionId, view: string | null): string | null {
  const views: readonly string[] = SUB_VIEWS[section];
  if (!views.length) return null;
  const current = section === "inbox" && view && Object.hasOwn(LEGACY_VIEWS, view) ? LEGACY_VIEWS[view] : view;
  return current && views.includes(current) ? current : views[0];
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
