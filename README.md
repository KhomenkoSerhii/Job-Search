# Job Search Next

[![CI](https://github.com/KhomenkoSerhii/Job-Search/actions/workflows/ci.yml/badge.svg)](https://github.com/KhomenkoSerhii/Job-Search/actions/workflows/ci.yml)

A private job search tool I built for my own search. It scans about 2,900 company
career sites and startup boards in the background, picks out the jobs that fit my
stack, explains why each one matched, and tracks what I do with them.

## What it does

The app has four sections.

- **Inbox.** Jobs from company sites, startup boards and DOU land in one list with a
  detail panel, split into three segments: matches (React roles, and AI-native roles
  that use my stack), all remote engineering roles, and startups. Every job is
  classified by role, seniority, region, salary and stack. A match gets a 0–100 score
  with the reason and quotes from the posting. Filters cover Ukraine/Europe, remote
  only, salary, AI-native roles and red flags (gambling, location limits, unpaid
  work). Jobs sort by publish date, can be marked as viewed and triaged from the
  keyboard.
- **Search.** A Google X-ray query builder over 16 ATS platforms and job boards; a
  direct fetch from 7 ATS platforms and 7 job boards with filters, deduplication and
  AI scoring; and Threads search.
- **Board.** A kanban from «Starred» to «Offer». A card added from the Inbox opens
  with the whole vacancy: score, why it matched, salary, flags and description.
- **Monitor.** Scan status, source errors, full rescans and the startup list refresh.

A scheduled Telegram digest with inline triage buttons sends new jobs from Search. The
interface is in English and Ukrainian, with light and dark themes, and installs as
a PWA.

| Google search | Job boards | Board |
|---|---|---|
| ![Google search](docs/screenshots/google-light.png) | ![Job boards](docs/screenshots/jobs-light.png) | ![Board](docs/screenshots/board-light.png) |
| ![Google search, dark theme](docs/screenshots/google-dark.png) | ![Job boards, dark theme](docs/screenshots/jobs-dark.png) | ![Board, dark theme](docs/screenshots/board-dark.png) |

The screenshots predate the current navigation and the Inbox. The deployment is
private, so there is no public demo.

## How it works

```mermaid
flowchart LR
  UI["Browser<br/>Next.js 16 · React 19"]

  subgraph Vercel["Vercel"]
    PROXY["Owner key check<br/>src/proxy.ts"]
    API["Route handlers"]
    TICK["Scan tick<br/>company sites"]
  end

  subgraph Supabase["Supabase · Postgres"]
    PGCRON["pg_cron<br/>every 10 min"]
    DB[("Jobs, sources<br/>RLS + RPCs")]
  end

  SCAN["GitHub Actions<br/>startup boards,<br/>full rescans"]
  SRC["ATS APIs, career pages,<br/>job boards, DOU"]
  LLM["Groq LLM"]

  UI --> PROXY --> API
  API --> DB
  API --> LLM
  PGCRON --> TICK
  TICK --> SRC
  TICK --> DB
  TICK -- "every 20 min" --> SCAN
  SCAN --> SRC
  SCAN --> DB
```

- **Private by design.** One owner key guards the whole app. The check runs on the
  server before any page or route, so without the key the server sends neither the
  app's HTML nor any data. Scheduled callers (cron jobs, a Telegram webhook) pass
  only with their own secret, which each route checks again.
- **Background scanning in two lanes.** Supabase `pg_cron` calls a Vercel function
  every 10 minutes; it scans company sources in batches under a time budget. Every
  other run also starts a GitHub Actions workflow for the startup boards and for
  full rescans, which keeps the heaviest work off the Vercel free-tier CPU limit.
  Lanes are leased, so two runs never scan the same batch.
- **Cheap rescans.** Each job keeps a fingerprint of its text, work arrangement and
  location. A job that was skipped before and has not changed is not evaluated again
  (on the largest board: 622 ms of CPU per check down to 33 ms).
- **Matching and classification.** Pure TypeScript rules: React and AI-native role
  detection, role and seniority from the title, regions from the location list
  before the description, salary parsing, stack detection and red flags. Each match
  carries its evidence.
- **Database access.** Every table has row-level security on and no policies. The
  app reaches the data only through security-definer SQL functions that only the
  service role may call, so the browser never holds a database key. The Inbox list
  is paginated and filtered in SQL.

## Stack

Next.js 16 (App Router), React 19, TypeScript (strict), Tailwind CSS v4, Radix UI,
TanStack Query, Zod, `motion`, `@dnd-kit`, Supabase (Postgres, `pg_cron`), Upstash
KV, Groq, GitHub Actions, Vercel.

## Quality

- Vitest unit tests for the matching, classification, scanning, API routes and
  components.
- SQL tests that run the migrations and the database functions on a throwaway
  Postgres.
- Playwright end-to-end tests against a production build, including the owner-key
  gate, and an axe-core WCAG 2.2 AA scan of every section and dialog in light and
  dark themes.
- CI runs lint, type check, unit tests, the build and the E2E tests on every pull
  request.

## Docs

- [Setup and reference](docs/setup.md): local development, deployment, environment
  variables, API routes, the Telegram digest.
- [Direct monitoring](docs/direct-monitoring.md): how sources are scanned, matched
  and classified.
- [Work plan](docs/plan.md).

## Licence

Source-available, all rights reserved: the code may be read and evaluated, but not
used without permission. See [LICENSE](LICENSE).
