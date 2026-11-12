# Intellias pagination verification

Live read-only check on 2026-09-16 against `career.intellias.com`:

- The public `fly_vacancies` API returned `total: 158` and 12 cards on page 1, so the bounded scan covers 14 pages.
- `fetchIntellias` parsed 20 target jobs and returned `complete: false`, because title filtering excludes other catalogue cards.
- Parsed title and description-length pairs were:
  - Lead Fullstack Engineer (C#,Angular) — 4667
  - Senior Full-Stack Developer (Kotlin/Java) — 5816
  - Senior JavaScript (Angular) Engineer — 3851
  - Senior Software Engineer — 3673
  - Senior Software Engineer — 3662
  - Lead/Principal Software Engineer (Python) — 5221
  - Senior Software Engineer — 3435
  - Lead/Principal Software Engineer (Python) — 5199
  - Senior Node.js Developer — 3093
  - Senior Software Engineer — 3290
  - Lead Software Engineer — 3148
  - Lead Software Engineer — 3148
  - Senior Software Engineer — 3290
  - Middle JavaScript Engineer (Angular) — 2621
  - Senior Full-Stack Engineer (React + Node.js) — 5823
  - Senior Desktop UI Software Engineer (Qt/QML) — 3934
  - Senior Software Engineer — 4051
  - Senior Medical Device Software Engineer (Python / C++) — 4192
  - Senior Embedded Software Engineer — 3442
  - Senior Software Engineer — 4051

The regression fixture has stale SSR cards and a current API page one; it verifies that discovery reads all cards from the API, avoiding mixed inventories.

## Root review and persisted check

On 2026-09-16, root ran the real local `scan_source` endpoint for Intellias after the active worker batch finished. Saved source status: `ok`; 20 descriptions processed; 5 jobs retained by matching (2 matches, 3 review). The remote match includes Senior Full-Stack Engineer (React + Node.js). Auto-apply remained false, application count stayed 1, and full-scan progress was unchanged. All 45 direct tests, TypeScript and targeted ESLint passed.

The successful baseline means these first collected Intellias jobs are visible in the regular list, not under “Only new”. Future discoveries can receive the new badge.
