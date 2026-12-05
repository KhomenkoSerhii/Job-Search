// Made-up vacancies, sources and scan log for the guest (demo) mode. Companies and people are
// invented; links point at example.com. Dates are counted back from "now", rounded to 10 minutes,
// so the demo never looks stale and stays the same between the requests of one visit.
import type { DirectJob, DirectMatch, DirectSnapshot, JobFlag, JobRole, Region, Salary, Seniority, TickLogEntry } from "../direct/types.ts";

/** A demo vacancy: a full job plus the lane its source belongs to. */
export type DemoJob = DirectJob & { startup: boolean; postedAt: string | null };

type Spec = {
  id: string; source: string; company: string; title: string; startup?: boolean;
  /** Hours since the scanner found it, and days since the company published it. */
  foundHours: number; postedDays: number;
  kind: DirectMatch["kind"]; technologies?: string[]; reason: string; evidence?: string[];
  role: JobRole | null; seniority?: Seniority | null; remote?: DirectJob["remote"];
  locations: string[]; regions: Region[]; openToUa: boolean | null; salary?: Salary | null; stack: string[];
  flags?: JobFlag[]; viewed?: boolean; isNew?: boolean; description: string;
};

const REACT_ROLE = "React / Next.js frontend-роль";
const REACT_DUTIES = "React та явні обов’язки з розробки frontend";
const AI_OURS = "AI-native роль із твоїм стеком (TypeScript / Node.js / React)";
const AI_CHECK = "AI-native роль: потрібно уточнити стек";
const CHECK_STACK = "Потрібно уточнити стек або частку frontend";
const NATIVE = "React Native: перевірити, чи є web frontend";
const NO_REACT = "Немає достатньої React frontend-відповідності";
const NOT_DEV = "Роль поза розробкою frontend";

const SPECS: Spec[] = [
  {
    id: "demo-01", source: "demo-quillfern", company: "Quillfern", title: "Senior Frontend Engineer (React)",
    foundHours: 2, postedDays: 1, kind: "match", technologies: ["React", "TypeScript", "Next.js", "GraphQL", "Redux"],
    reason: REACT_ROLE, evidence: ["You will build the editor and the review flow in React and TypeScript, on top of Next.js."],
    role: "frontend", seniority: "senior", locations: ["Remote — Europe"], regions: ["europe"], openToUa: true,
    salary: { min: 70000, max: 90000, currency: "EUR", period: "year" }, stack: ["React", "TypeScript", "Next.js", "GraphQL", "Redux"], isNew: true,
    description: `Quillfern makes a writing tool for legal teams. About 40 people, fully remote across Europe.

What you will do
- You will build the editor and the review flow in React and TypeScript, on top of Next.js.
- Own features from the API contract (GraphQL) to the release.
- Keep the app fast: large documents, offline drafts, real-time comments.

What we look for
- 5+ years with React, strong TypeScript.
- Experience with Redux or a similar state library in a large app.
- Comfortable working async with a team in four time zones.

Salary: €70,000–90,000 a year, 30 days off, a home office budget.`,
  },
  {
    id: "demo-02", source: "demo-brightloop", company: "Brightloop", title: "Frontend Engineer", startup: true,
    foundHours: 5, postedDays: 2, kind: "match", technologies: ["React", "Next.js", "TypeScript", "Tailwind"],
    reason: REACT_ROLE, evidence: ["Our web app is Next.js with React Server Components and Tailwind."],
    role: "frontend", seniority: "mid", locations: ["Remote (Worldwide)"], regions: ["worldwide"], openToUa: true,
    stack: ["React", "Next.js", "TypeScript", "Tailwind"], isNew: true,
    description: `Brightloop is a seed-stage startup that helps small shops run loyalty programs. We are 9 people.

The role
- Our web app is Next.js with React Server Components and Tailwind.
- You will ship the merchant dashboard and the customer widget.
- Work closely with the founders and the one designer.

You
- 3+ years building React apps in production.
- You like small teams and shipping every day.

Remote, any time zone with 4 hours of overlap with CET.`,
  },
  {
    id: "demo-03", source: "demo-kestrelwave", company: "Kestrelwave", title: "AI Product Engineer (TypeScript)", startup: true,
    foundHours: 8, postedDays: 3, kind: "match", technologies: ["TypeScript", "Node.js", "React", "OpenAI API"],
    reason: AI_OURS, evidence: ["You will build LLM features end to end: prompts, evaluation, the Node.js service and the React UI."],
    role: "fullstack", seniority: "senior", locations: ["Remote — EMEA"], regions: ["emea"], openToUa: true,
    salary: { min: 6000, max: 8000, currency: "USD", period: "month" }, stack: ["AI-native", "TypeScript", "Node.js", "React"], isNew: true,
    description: `Kestrelwave builds an AI assistant for customer support teams.

What you will do
- You will build LLM features end to end: prompts, evaluation, the Node.js service and the React UI.
- Measure quality with offline evals and real user feedback.
- Decide with the team what the model should and should not do.

What we look for
- Strong TypeScript, on both the server and the client.
- You have shipped at least one feature that uses an LLM API.

$6,000–8,000 a month, remote in EMEA.`,
  },
  {
    id: "demo-04", source: "demo-lumengrid", company: "Lumengrid", title: "Middle React Developer",
    foundHours: 11, postedDays: 2, kind: "match", technologies: ["React", "Redux", "TypeScript", "REST"],
    reason: REACT_ROLE, evidence: ["We need a React developer to grow the energy monitoring dashboard."],
    role: "frontend", seniority: "mid", locations: ["Remote — Ukraine"], regions: ["ukraine"], openToUa: true,
    salary: { min: 3500, max: 4500, currency: "USD", period: "month" }, stack: ["React", "Redux", "TypeScript", "REST"],
    description: `Lumengrid makes software for solar farms. The product team is in Kyiv and Lviv.

The job
- We need a React developer to grow the energy monitoring dashboard.
- Charts with a lot of data, tables, alerts.
- REST API, Redux Toolkit, TypeScript.

Requirements
- 2+ years with React.
- Upper-Intermediate English.

$3,500–4,500 a month, fully remote in Ukraine.`,
  },
  {
    id: "demo-05", source: "demo-saltbox", company: "Saltbox Finance", title: "Senior Fullstack Engineer (React / Node.js)",
    foundHours: 14, postedDays: 4, kind: "match", technologies: ["React", "Node.js", "TypeScript", "PostgreSQL", "MongoDB"],
    reason: REACT_DUTIES, evidence: ["About 60% of the work is the React client: onboarding, payments and the account pages."],
    role: "fullstack", seniority: "senior", locations: ["Remote — Poland", "Remote — Ukraine", "Remote — Portugal"], regions: ["europe", "ukraine"], openToUa: true,
    salary: { min: 5500, max: 7000, currency: "USD", period: "month" }, stack: ["React", "Node.js", "TypeScript", "PostgreSQL", "MongoDB"],
    description: `Saltbox Finance is a bookkeeping app for freelancers.

What you will do
- About 60% of the work is the React client: onboarding, payments and the account pages.
- The rest is Node.js services with PostgreSQL and a bit of MongoDB.
- Code review, on-call one week in eight.

You have
- 5+ years of web development, React and Node.js in production.
- Experience with payments is a plus.`,
  },
  {
    id: "demo-06", source: "demo-paperkite", company: "Paperkite", title: "Founding Frontend Engineer", startup: true,
    foundHours: 20, postedDays: 5, kind: "match", technologies: ["React", "TypeScript", "Next.js", "Socket.IO", "Zustand"],
    reason: REACT_ROLE, evidence: ["You will be the first frontend engineer and set up how we build the React app."],
    role: "frontend", seniority: "lead", locations: ["Remote — Europe"], regions: ["europe"], openToUa: true,
    salary: { min: 80000, max: 110000, currency: "EUR", period: "year" }, stack: ["React", "TypeScript", "Next.js", "Socket.IO", "Zustand"],
    description: `Paperkite is a whiteboard for product teams. Pre-seed, 4 people, remote in Europe.

The role
- You will be the first frontend engineer and set up how we build the React app.
- Real-time collaboration over Socket.IO, canvas rendering, Zustand for state.
- Hire the next two frontend engineers with us.

You
- 6+ years with React and TypeScript.
- You have built something real-time before.

€80,000–110,000 a year plus equity.`,
  },
  {
    id: "demo-07", source: "demo-fernhill", company: "Fernhill Care", title: "Frontend Developer (React)",
    foundHours: 30, postedDays: 6, kind: "match", technologies: ["React", "TypeScript", "Next.js"],
    reason: REACT_ROLE, evidence: ["Build the patient booking app in React and Next.js."],
    role: "frontend", seniority: "mid", locations: ["Remote — Poland", "Remote — Ukraine"], regions: ["europe", "ukraine"], openToUa: true,
    stack: ["React", "TypeScript", "Next.js"], viewed: true,
    description: `Fernhill Care runs a network of small clinics.

What you will do
- Build the patient booking app in React and Next.js.
- Make it accessible: many of our patients are over 65.
- Work with the backend team on the booking API.

Requirements
- 3+ years with React and TypeScript.
- You care about accessibility.`,
  },
  {
    id: "demo-08", source: "demo-orbitwell", company: "Orbitwell", title: "Lead Frontend Engineer",
    foundHours: 26, postedDays: 3, kind: "match", technologies: ["React", "TypeScript", "GraphQL", "Next.js"],
    reason: REACT_ROLE, evidence: ["Lead a team of four React engineers on the customer portal."],
    role: "frontend", seniority: "lead", locations: ["Remote — United States"], regions: ["us"], openToUa: false,
    salary: { min: 170000, max: 200000, currency: "USD", period: "year" }, stack: ["React", "TypeScript", "GraphQL", "Next.js"],
    flags: [{ kind: "location", evidence: "Локації: Remote — United States" }],
    description: `Orbitwell makes fleet software for delivery companies.

The role
- Lead a team of four React engineers on the customer portal.
- Next.js, GraphQL, TypeScript.

You must be based in the United States and able to work US Eastern hours.`,
  },
  {
    id: "demo-09", source: "demo-glassmoth", company: "Glassmoth Games", title: "React Developer",
    foundHours: 40, postedDays: 8, kind: "match", technologies: ["React", "TypeScript", "Redux"],
    reason: REACT_ROLE, evidence: ["Build the lobby and the cashier pages in React."],
    role: "frontend", seniority: "mid", locations: ["Remote — Europe"], regions: ["europe"], openToUa: true,
    stack: ["React", "TypeScript", "Redux"],
    flags: [{ kind: "gambling", evidence: "We make real-money online casino games." }],
    description: `Glassmoth Games is a studio in Malta. We make real-money online casino games.

What you will do
- Build the lobby and the cashier pages in React.
- Work with the game team on the slot game launcher.

Requirements
- 2+ years with React, Redux and TypeScript.`,
  },
  {
    id: "demo-10", source: "demo-mosaicroute", company: "Mosaicroute", title: "Frontend Engineer",
    foundHours: 140, postedDays: 9, kind: "match", technologies: ["React", "TypeScript", "Storybook"],
    reason: REACT_ROLE, evidence: ["You will own our React design system in Storybook."],
    role: "frontend", seniority: "senior", locations: ["Remote (Worldwide)"], regions: ["worldwide"], openToUa: true,
    stack: ["React", "TypeScript", "Storybook"],
    description: `Mosaicroute plans routes for freight companies.

What you will do
- You will own our React design system in Storybook.
- Help three product teams adopt it.

You
- 5+ years of frontend work, most of it with React.
- You have built or maintained a component library.`,
  },
  {
    id: "demo-11", source: "demo-velarobo", company: "Velarobo", title: "AI-native Full-Stack Engineer", startup: true,
    foundHours: 50, postedDays: 4, kind: "review", technologies: ["Python", "TypeScript"],
    reason: AI_CHECK, evidence: ["Most of our agent code is Python; the console is TypeScript."],
    role: "fullstack", seniority: "senior", locations: ["Remote — Europe"], regions: ["europe"], openToUa: true,
    stack: ["AI-native", "Python", "TypeScript"],
    description: `Velarobo builds AI agents that test warehouse robots in simulation.

The role
- Most of our agent code is Python; the console is TypeScript.
- You will work on both, with more Python at first.

You
- You have built products on top of LLMs.
- Python and TypeScript.`,
  },
  {
    id: "demo-12", source: "demo-harborlight", company: "Harborlight Analytics", title: "Frontend Engineer (Vue)",
    foundHours: 60, postedDays: 5, kind: "review", technologies: ["TypeScript", "JavaScript"],
    reason: CHECK_STACK, evidence: ["The app is Vue 3 with TypeScript; we are open to React engineers who want to switch."],
    role: "frontend", seniority: "mid", locations: ["Remote — EMEA"], regions: ["emea"], openToUa: true,
    stack: ["Vue", "TypeScript", "JavaScript"],
    description: `Harborlight Analytics makes dashboards for port operators.

The role
- The app is Vue 3 with TypeScript; we are open to React engineers who want to switch.
- Lots of maps and charts.

Requirements
- 3+ years of frontend work.`,
  },
  {
    id: "demo-13", source: "demo-tallowfin", company: "Tallowfin", title: "React Native Developer",
    foundHours: 70, postedDays: 6, kind: "review", technologies: ["React Native", "TypeScript", "Redux"],
    reason: NATIVE, evidence: ["Build our iOS and Android app in React Native."],
    role: "mobile", seniority: "mid", locations: ["Remote — Europe"], regions: ["europe"], openToUa: true,
    stack: ["React Native", "TypeScript", "Redux"],
    description: `Tallowfin is a habit tracker with 2 million users.

The role
- Build our iOS and Android app in React Native.
- There is a small web app too, also React.

Requirements
- 2+ years with React Native.`,
  },
  {
    id: "demo-14", source: "demo-copperleaf", company: "Copperleaf Studio", title: "Software Engineer, Web",
    foundHours: 90, postedDays: 7, kind: "review", technologies: ["JavaScript", "TypeScript", "React"],
    reason: CHECK_STACK, evidence: ["You will split your time between client projects in React and our internal Rails tools."],
    role: "general", seniority: "mid", locations: ["Remote — Ukraine", "Remote — Poland"], regions: ["ukraine", "europe"], openToUa: true,
    salary: { min: 2800, max: 3800, currency: "USD", period: "month" }, stack: ["React", "TypeScript", "Ruby on Rails"],
    description: `Copperleaf Studio is a small agency that builds web apps for nonprofits.

The role
- You will split your time between client projects in React and our internal Rails tools.

You
- 2+ years of web development.`,
  },
  {
    id: "demo-15", source: "demo-mosaicroute", company: "Mosaicroute", title: "Frontend Intern",
    foundHours: 100, postedDays: 8, kind: "review", technologies: ["React", "JavaScript"],
    reason: CHECK_STACK, evidence: ["Learn React on real features with a mentor."],
    role: "frontend", seniority: "junior", locations: ["Remote — Europe"], regions: ["europe"], openToUa: true,
    stack: ["React", "JavaScript"],
    flags: [{ kind: "unpaid", evidence: "This is an unpaid internship for 3 months." }],
    description: `Mosaicroute internship program.

- Learn React on real features with a mentor.
- This is an unpaid internship for 3 months.`,
  },
  {
    id: "demo-16", source: "demo-quillfern", company: "Quillfern", title: "Backend Engineer (Go)",
    foundHours: 3, postedDays: 1, kind: "skip", reason: NO_REACT,
    role: "backend", seniority: "senior", locations: ["Remote — Europe"], regions: ["europe"], openToUa: true, stack: ["Go", "PostgreSQL"],
    description: `Quillfern is hiring a backend engineer for the document storage service. Go, PostgreSQL, Kafka.`,
  },
  {
    id: "demo-17", source: "demo-brightloop", company: "Brightloop", title: "Platform Engineer", startup: true,
    foundHours: 16, postedDays: 2, kind: "skip", reason: NO_REACT,
    role: "backend", seniority: "mid", locations: ["Remote (Worldwide)"], regions: ["worldwide"], openToUa: true, stack: ["Node.js", "AWS", "Terraform"],
    description: `Brightloop needs someone to own our AWS setup: Terraform, CI, monitoring. Some Node.js.`,
  },
  {
    id: "demo-18", source: "demo-saltbox", company: "Saltbox Finance", title: "Data Engineer",
    foundHours: 36, postedDays: 4, kind: "skip", reason: NO_REACT,
    role: "general", seniority: "senior", locations: ["Remote — Europe"], regions: ["europe"], openToUa: true, stack: ["Python", "PostgreSQL"],
    description: `Saltbox Finance is looking for a data engineer to build our reporting pipelines. Python, dbt, PostgreSQL.`,
  },
  {
    id: "demo-19", source: "demo-lumengrid", company: "Lumengrid", title: "iOS Engineer",
    foundHours: 44, postedDays: 5, kind: "skip", reason: NO_REACT,
    role: "mobile", seniority: "mid", locations: ["Remote — Ukraine"], regions: ["ukraine"], openToUa: true, stack: ["Swift"],
    description: `Lumengrid is building a native iOS app for field engineers. Swift, SwiftUI.`,
  },
  {
    id: "demo-20", source: "demo-paperkite", company: "Paperkite", title: "Senior Backend Engineer (Elixir)", startup: true,
    foundHours: 80, postedDays: 6, kind: "skip", reason: NO_REACT,
    role: "backend", seniority: "senior", locations: ["Remote — Europe"], regions: ["europe"], openToUa: true, stack: ["Elixir", "PostgreSQL"],
    description: `Paperkite needs a backend engineer for the real-time sync server. Elixir and Phoenix.`,
  },
  {
    id: "demo-21", source: "demo-kestrelwave", company: "Kestrelwave", title: "Product Designer", startup: true,
    foundHours: 24, postedDays: 2, kind: "skip", reason: NOT_DEV,
    role: null, remote: "hybrid", locations: ["Berlin (hybrid)"], regions: ["europe"], openToUa: null, stack: [],
    description: `Kestrelwave is hiring a product designer in Berlin, 2 days a week in the office.`,
  },
];

const HOUR = 3_600_000;
const iso = (ms: number) => new Date(ms).toISOString();
/** "Now" rounded down to 10 minutes, so the dates do not move between the requests of one visit. */
const anchor = (now: Date) => Math.floor(now.getTime() / 600_000) * 600_000;

function score(kind: DirectMatch["kind"], technologies: string[]): number {
  return kind === "skip" ? 0 : Math.min(100, (kind === "match" ? 65 : 25) + technologies.length * 2);
}

export function demoJobs(now = new Date()): DemoJob[] {
  const t = anchor(now);
  return SPECS.map((s) => {
    const technologies = s.technologies ?? [];
    const firstSeen = iso(t - s.foundHours * HOUR);
    const postedAt = iso(t - s.postedDays * 24 * HOUR - 9 * HOUR);
    return {
      id: s.id, sourceId: s.source, company: s.company, title: s.title,
      url: `https://example.com/demo/${s.id}`, applyUrl: "", description: s.description,
      locations: s.locations, remote: s.remote ?? "remote", published: postedAt, postedAt,
      firstSeen, lastSeen: iso(t), updatedAt: firstSeen,
      isNew: !!s.isNew, closed: false, viewed: !!s.viewed,
      match: { kind: s.kind, score: score(s.kind, technologies), technologies, evidence: s.evidence ?? [], reason: s.reason },
      flags: s.flags ?? [], role: s.role, seniority: s.seniority ?? null, regions: s.regions,
      openToUa: s.openToUa, salary: s.salary ?? null, stack: s.stack, startup: !!s.startup,
    };
  });
}

type SourceSpec = { id: string; name: string; ats?: string; startup?: boolean; minutesAgo: number; error?: string; pending?: boolean; enabled?: boolean };

const SOURCE_SPECS: SourceSpec[] = [
  { id: "demo-quillfern", name: "Quillfern", ats: "greenhouse", minutesAgo: 12 },
  { id: "demo-brightloop", name: "Brightloop", ats: "ashby", startup: true, minutesAgo: 25 },
  { id: "demo-kestrelwave", name: "Kestrelwave", ats: "ashby", startup: true, minutesAgo: 25 },
  { id: "demo-lumengrid", name: "Lumengrid", ats: "lever", minutesAgo: 18 },
  { id: "demo-saltbox", name: "Saltbox Finance", ats: "workable", minutesAgo: 6 },
  { id: "demo-paperkite", name: "Paperkite", ats: "ashby", startup: true, minutesAgo: 45 },
  { id: "demo-fernhill", name: "Fernhill Care", ats: "greenhouse", minutesAgo: 33 },
  { id: "demo-orbitwell", name: "Orbitwell", ats: "lever", minutesAgo: 21 },
  { id: "demo-glassmoth", name: "Glassmoth Games", minutesAgo: 240 },
  { id: "demo-mosaicroute", name: "Mosaicroute", ats: "smartrecruiters", minutesAgo: 9 },
  { id: "demo-velarobo", name: "Velarobo", ats: "lever", startup: true, minutesAgo: 45 },
  { id: "demo-harborlight", name: "Harborlight Analytics", ats: "greenhouse", minutesAgo: 27 },
  { id: "demo-tallowfin", name: "Tallowfin", ats: "workable", minutesAgo: 15 },
  { id: "demo-copperleaf", name: "Copperleaf Studio", minutesAgo: 300 },
  { id: "demo-ironbark", name: "Ironbark Systems", minutesAgo: 40, error: "HTTP 403: сайт обмежує автоматичний доступ" },
  { id: "demo-pebbleworks", name: "Pebbleworks", minutesAgo: 360, error: "Потрібен парсер: на сторінці немає JobPosting" },
  { id: "demo-sundial", name: "Sundial Labs", minutesAgo: 720, error: "getaddrinfo ENOTFOUND careers.example.com" },
  { id: "demo-marlow", name: "Marlow & Pike", minutesAgo: 55, error: "Час очікування відповіді вичерпано" },
  { id: "demo-oakhaven", name: "Oakhaven Health", minutesAgo: 0, pending: true, enabled: false },
];

function demoSources(t: number, jobs: DemoJob[]): DirectSnapshot["sources"] {
  return SOURCE_SPECS.map((s) => {
    const tracked = jobs.filter((j) => j.sourceId === s.id).length;
    const ok = !s.error && !s.pending;
    return {
      id: s.id, name: s.name, url: `https://example.com/careers/${s.id.slice(5)}`, ats: s.ats, enabled: s.enabled ?? true,
      status: s.pending ? "pending" : s.error ? "error" : "ok",
      lastChecked: s.pending ? undefined : iso(t - s.minutesAgo * 60_000),
      nextCheck: s.pending ? undefined : iso(t - s.minutesAgo * 60_000 + (s.startup ? 60 : 30) * 60_000),
      error: s.error, count: ok ? tracked + 3 : undefined, baseline: ok,
      group: s.startup ? "startups" : undefined, trackedCount: tracked,
    };
  });
}

function demoTicks(t: number): TickLogEntry[] {
  return Array.from({ length: 8 }, (_, i) => {
    const lane = i % 2 ? "startups" : "main";
    return {
      at: iso(t - (i * 10 + 4) * 60_000), lane, checked: lane === "main" ? 42 - i : 18,
      errors: i === 2 ? 1 : 0, newJobs: i === 0 ? 2 : i === 3 ? 1 : 0,
      durationMs: (lane === "main" ? 31_000 : 22_000) + i * 1_300, note: "",
    } satisfies TickLogEntry;
  });
}

export function demoSnapshot(now = new Date()): DirectSnapshot {
  const t = anchor(now);
  const jobs = demoJobs(now);
  const sources = demoSources(t, jobs);
  return {
    settings: { monitoring: true, autoApply: false, intervalMinutes: 30, dailyLimit: 10 },
    candidate: { name: "", email: "", phone: "", linkedin: "", github: "", location: "", resumeName: "" },
    workerHeartbeat: null, workerMode: null, lastScan: iso(t - 4 * 60_000),
    startupsRefresh: { status: "done", startedAt: iso(t - 72 * HOUR), finishedAt: iso(t - 72 * HOUR + 90_000), count: 4 },
    totalCatalog: sources.length,
    sources,
    // The snapshot carries no descriptions, like the real one (db.snapshot).
    jobs: jobs.map((job) => {
      const { description, startup, postedAt, ...rest } = job;
      void description; void startup; void postedAt;
      return rest;
    }),
    applications: [],
    lanes: { main: null, startups: null }, progress: { main: null, startups: null },
    ticks: demoTicks(t), revision: 1,
  };
}
