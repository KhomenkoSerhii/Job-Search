# Hiring startups with public ATS job boards

**What it is:** `startups.json` lists startups that are hiring and whose open roles are readable through a public ATS API (Ashby, Lever, Greenhouse, Workable). Only companies with at least one frontend/fullstack/React/TypeScript/Next.js/software-engineer style role (`relevantJobs >= 1`) are kept.

**Sources:**
- Y Combinator currently-hiring list: https://yc-oss.github.io/api/companies/hiring.json (1502 companies). ATS slugs come from the company's homepage links first, then guessed from the YC slug and name.
- Hacker News "Ask HN: Who is hiring?" threads from the last 2 months (Oct 2026 and Nov 2026), via the Algolia HN API. ATS links are pulled from comment text.

**Re-run:** `node research/startups/collect.mjs` (Node 25, no dependencies, about 7 minutes; writes `startups.json` next to the script).

**Date:** collected 2026-11-09.

**Counts:** 323 entries (ashby 264, greenhouse 41, lever 18, workable 0). Sources: 290 from YC, 39 from HN. Total relevantJobs: 1292.

**Method notes:** at most 6 requests in flight, 10s timeout per request, errors skipped. Companies are deduped by `ats` value. Entries with a YC and an HN source are listed once with both sources.
