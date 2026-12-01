# Hiring startups with public ATS job boards

**What it is:** `startups.json` lists startups that are hiring and whose open roles are readable through a public ATS API (Ashby, Lever, Greenhouse, Workable). Only companies with at least one frontend/fullstack/React/TypeScript/Next.js/software-engineer style role (`relevantJobs >= 1`) are kept.

**Sources:**
- Y Combinator currently-hiring list: https://yc-oss.github.io/api/companies/hiring.json (1502 companies). ATS slugs come from the company's homepage links first, then guessed from the YC slug and name.
- Hacker News "Ask HN: Who is hiring?" threads from the last 6 months, via the Algolia HN API. ATS links are pulled from comment text.
- remoteintech/remote-jobs (https://github.com/remoteintech/remote-jobs, ISC license): ~880 remote-first company profiles. Only profiles hiring `worldwide`, `europe`, `americas-europe` or `emea` (or with no region) are used. ATS slugs come from links in the profile, then the careers page (or homepage), then guessed from the profile slug and name.

**Re-run:** `node research/startups/collect.mjs` (Node 25, no dependencies, about 7 minutes; writes `startups.json` next to the script).

**Date:** collected 2026-11-09.

**Counts:** 323 entries (ashby 264, greenhouse 41, lever 18, workable 0). Sources: 290 from YC, 39 from HN. Total relevantJobs: 1292.

**Method notes:** at most 6 requests in flight, 10s timeout per request, errors skipped. Time budgets: YC 22 min, remoteintech 10 min, whole run 34 min (the GitHub Actions job times out at 40). Companies are deduped by `ats` value. Entries with a YC and an HN source are listed once with both sources.
