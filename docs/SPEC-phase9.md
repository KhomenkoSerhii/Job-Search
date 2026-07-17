# Phase 9 — «Ресурси» tab: curated directory of job-search sites

New tab «🌐 Ресурси / Resources» — a curated, categorized directory of job
sites with short descriptions, so users know where else to search manually
beyond the automated tabs. Pure client feature, no API.

## Data (`src/lib/resources.ts`)

```ts
export interface JobResource {
  id: string;
  name: string;          // brand name, untranslated
  url: string;
  descKey: string;       // i18n key for the 1–2 sentence description
  tags: string[];        // from a fixed set: "remote","ukraine","europe","ai",
                         // "startups","aggregator","freelance","salary-data"
  free: boolean;
}
export interface ResourceCategory {
  id: string; labelKey: string; resources: JobResource[];
}
export const RESOURCE_CATEGORIES: ResourceCategory[];
```

Categories & entries (descriptions must be honest and specific — what the site
is, what it's best for, any catch; write BOTH uk and en versions in the i18n
dicts):

User explicitly requested these — MUST be included: **hiring.cafe**,
**jobanni.com**, **simplify.jobs**, **workatastartup.com**.

1. **Агрегатори й пошуковики / Aggregators & search engines**: hiring.cafe
   (searches thousands of ATS boards directly — closest analog to this app's
   Jobs tab), jobanni.com (job aggregator — visit the site to describe it
   accurately; if unclear, describe what's verifiable), simplify.jobs
   (aggregated search + application autofill extension + tracker), LinkedIn
   Jobs (the baseline — set up alerts), Indeed (volume, mixed quality),
   Otta/welcometothejungle (curated tech matching).
2. **Remote-борди / Remote boards**: Remotive, RemoteOK, WeWorkRemotely,
   Himalayas, Working Nomads (note which are already ingested automatically by
   the ⚡ Jobs tab — remotive/remoteok/arbeitnow/jobicy — a small
   «в апці / in-app» badge via tag "in-app" added to the tag set).
3. **Український ринок / Ukrainian market**: DOU (also in-app via RSS), Djinni
   (anonymous profile, recruiters come to you — must-have for UA devs),
   NoFluffJobs (salary ranges required in postings).
4. **Стартапи / Startups**: workatastartup.com (YC Work at a Startup — apply
   straight to YC founders), Wellfound (ex-AngelList).
5. **Дані про зарплати й компанії / Salary & company intel**: levels.fyi,
   Glassdoor, DOU salary stats (UA).

~18–22 entries total. Verify each URL responds with curl before including;
drop dead ones — EXCEPT the four user-requested sites: if one of them fails
the check, keep it anyway and note it in the report.

## UI (`src/components/ResourcesTab.tsx`)

- Category sections with header; responsive card grid
  (`grid sm:grid-cols-2 lg:grid-cols-3 gap-3`).
- Card: name (bold, links out `target=_blank rel=noopener`), description
  (`t(descKey)`), tag chips (translated labels via `resources.tag.<tag>`
  keys), «in-app» badge highlighted with accent when tag present, «безкоштовно /
  free» chip when `free`.
- Top of the tab: tag filter — row of toggle chips (all tags present in data);
  active tags filter cards (OR semantics). «Всі / All» resets.
- Match existing card/visual language (borders, radii, CSS vars).

## Wiring

- `src/app/page.tsx`: add tab id "resources", label `t("tabs.resources")`,
  after the board tab.
- i18n: `tabs.resources`, `resources.tag.*` for every tag, `resources.cat.*`
  for the 5 categories, and one `resources.desc.<id>` per resource — in BOTH
  uk.ts and en.ts, exact key parity.

## Verify
tsc clean, tests green, build passes, i18n parity, all URLs verified live.
No dev server. Report: entries count, dropped URLs, parity count.
