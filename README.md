# Job Search Next

[![CI](https://github.com/KhomenkoSerhii/Job-Search/actions/workflows/ci.yml/badge.svg)](https://github.com/KhomenkoSerhii/Job-Search/actions/workflows/ci.yml)

A private job search tool I built for my own search. It scans about 2,900 company
career sites and startup boards in the background, picks out the jobs that fit my
stack, explains why each one matched, and tracks what I do with them.

## What it does

The app has four sections.

- **Inbox.** Jobs from company sites, startup boards and DOU land in one list with a
  detail panel, split into three segments: matches (React roles, plus AI-native,
  founding, product and full-stack roles that use my stack), all remote engineering roles, and startups. Every job is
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

| Inbox | Search | Board | Monitor |
|---|---|---|---|
| ![Inbox: the list of matches and a vacancy with its score and description](docs/screenshots/inbox-light.png) | ![Search: the Google X-ray query builder](docs/screenshots/search-light.png) | ![Board: the kanban](docs/screenshots/board-light.png) | ![Monitor: scan status and the full rescan](docs/screenshots/monitor-light.png) |
| ![Inbox, dark theme](docs/screenshots/inbox-dark.png) | ![Search, dark theme](docs/screenshots/search-dark.png) | ![Board, dark theme](docs/screenshots/board-dark.png) | ![Monitor, dark theme](docs/screenshots/monitor-dark.png) |

The Board shows made-up demo cards. To look around without the key, press «Увійти як
гість» on the login page: 10 minutes of the real vacancies, read only, once a day.

## How it works

```mermaid
flowchart LR
  UI["Browser<br/>Next.js 16 · React 19"]

  subgraph Vercel["Vercel"]
    PROXY["Owner key check<br/>src/proxy.ts"]
    API["Route handlers"]
  end

  subgraph Supabase["Supabase · Postgres"]
    PGCRON["pg_cron<br/>every 10 min"]
    DB[("Jobs, sources<br/>RLS + RPCs")]
  end

  SCAN["GitHub Actions<br/>Direct scan:<br/>companies, startups,<br/>full rescans"]
  SRC["ATS APIs, career pages,<br/>job boards, DOU"]
  LLM["Groq LLM"]

  UI --> PROXY --> API
  API --> DB
  API --> LLM
  PGCRON -- "GitHub API,<br/>every 10 min" --> SCAN
  SCAN --> SRC
  SCAN --> DB
```

- **Private by design.** One owner key guards the whole app. The check runs on the
  server before any page or route, so without the key the server sends neither the
  app's HTML nor any data. Scheduled callers (cron jobs, a Telegram webhook) pass
  only with their own secret, which each route checks again.
- **Guest access.** A guest gets a cookie signed with the owner key that holds its end
  time, 10 minutes ahead. The server lets it read the vacancies and sources only, with
  the personal data (application details, CV, the owner's Board) left out; every write,
  scan, AI call and sync answers 403. One visit a day per IP address and per device:
  the database keeps only HMAC hashes of both.
- **Background scanning in GitHub Actions.** Every 10 minutes Supabase `pg_cron` starts
  the `Direct scan` workflow through the GitHub API (`workflow_dispatch`). It scans company
  sources and startup boards in two lanes, in batches under a time budget, and runs full
  rescans. Vercel only serves the app, so it stays far under the free-tier CPU limit, and
  Actions minutes are free in a public repository. Lanes are leased, so two runs never
  scan the same batch.
- **Scheduling.** Three schedulers share the work:
  - Supabase **`pg_cron`** starts the scan every 10 minutes and purges old jobs daily;
    GitHub's own `cron` schedule starts late or not at all, so it stays only as an hourly
    fallback;
  - a weekly **GitHub Actions** `cron` refreshes the startup list;
  - **Vercel Cron** runs the Telegram digest.
- **Cheap rescans.** Each job keeps a fingerprint of its text, work arrangement and
  location. A job that was skipped before and has not changed is not evaluated again
  (on the largest board: 622 ms of CPU per check down to 33 ms).
- **Matching and classification.** Pure TypeScript rules: React, AI-native and
  founding / product / full-stack role detection, role and seniority from the title, regions from the location list
  before the description, salary parsing, stack detection and red flags. Each match
  carries its evidence.
- **Database access.** Every table has row-level security on and no policies. The
  app reaches the data only through security-definer SQL functions that only the
  service role may call, so the browser never holds a database key. The Inbox list
  is paginated and filtered in SQL.

## Stack

| Area | Tools |
|---|---|
| Framework | Next.js 16 (App Router, route handlers, `proxy.ts`), React 19, TypeScript (strict) |
| UI | Tailwind CSS v4, Radix UI (dialog, select, checkbox, accordion), `class-variance-authority`, `tailwind-merge`, `lucide-react`, `motion`, `@dnd-kit/core` (drag and drop), `react-loading-skeleton`, `driver.js` (product tour) |
| Data on the client | TanStack Query 5, Zod 4, `localStorage` with cross-tab sync |
| Backend | Supabase: Postgres 17 with RLS and security-definer SQL functions, `pg_cron`, `pg_net`, Vault, Storage; Upstash Redis (KV) for statuses and settings |
| AI | Groq (`groq-sdk`) for job scoring and cover letters in Search |
| Scanning | Native `fetch` against ATS APIs (Ashby, Lever, Greenhouse, Workable, SmartRecruiters), JSON-LD on career pages, DOU RSS; Node scripts run the same TypeScript (`scripts/direct/scan.ts`) |
| Integrations | Telegram Bot API (digest, inline buttons, webhook), GitHub REST API (`workflow_dispatch`), an MCP server over the job data (`@modelcontextprotocol/sdk`) |
| Hosting and jobs | Vercel (Fluid compute, Vercel Cron), GitHub Actions (CI, scanning, startup list refresh), Supabase `pg_cron` |
| Testing | Vitest with jsdom, Playwright, `@axe-core/playwright`, SQL tests on a local PostgreSQL |
| Tooling | ESLint (`eslint-config-next`), PostCSS, `tw-animate-css` |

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
