// Splits the Jobs tab into two workspaces: 🇺🇦 Ukrainian and 🌍 global.
// Each workspace loads its own company/board list (state under a suffixed key
// in localStorage), and this module decides whether a job belongs to a workspace.

import type { Job, Source } from "@/lib/types";

export type Workspace = "ua" | "global";

// Combined criterion for whether a job is "Ukrainian" (agreed with the user):
// a DOU source, or a UA-location mention in the location/title/company/description.
const UA_TEXT =
  /ukrain|kyiv|kiev|lviv|kharkiv|dnipro|odesa|odessa|укра[иї]н|київ|льв[іо]в|харк[іо]в|дніпро|одеса/i;

export function isUkrainianJob(job: Job): boolean {
  // DOU and Djinni are Ukrainian boards; their jobs are always for the UA market.
  if (job.source === "dou" || job.source === "djinni") return true;
  return UA_TEXT.test(
    `${job.locations.join(" ")} ${job.title} ${job.company} ${job.description}`,
  );
}

// Jobs from ATS companies belong to whichever workspace loaded them (each
// workspace has its own company list). Board jobs are classified by content —
// so a global board added to the UA workspace only shows UA jobs, and vice
// versa. This keeps the two workspaces exact complements.
const COMPANY_SOURCES = new Set<Source>([
  "ashby",
  "lever",
  "greenhouse",
  "smartrecruiters",
  "workable",
  "bamboohr",
  "workday",
]);

export function belongsToWorkspace(job: Job, ws: Workspace): boolean {
  if (COMPANY_SOURCES.has(job.source)) return true;
  return ws === "ua" ? isUkrainianJob(job) : !isUkrainianJob(job);
}
