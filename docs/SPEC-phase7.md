# Phase 7 — wider jobs table + company reviews (links + AI note)

Three parts. `src/lib/types.ts` already updated: `AiScore` gained optional
`companyNote?: string`. Do NOT edit types.

## 7A. Wider layout

- `src/app/page.tsx`: widen the container `max-w-[1200px]` → `max-w-[1440px]`
  (affects all tabs — fine; board benefits too).
- `src/components/JobsTable.tsx`: table currently `min-w-[720px]`. Bump the
  minimum so columns breathe (`min-w-[900px]`), keep the `overflow-x-auto`
  wrapper. Slightly increase row vertical padding for readability
  (e.g. `py-2` → `py-2.5`). Don't remove the horizontal-scroll safety.

## 7B. «Reviews» column (reliable link-outs, no API)

Add a column **«Відгуки / Reviews»** between «$» (salary) and «Статус» in
JobsTable. For each row render 3 tiny link buttons that open a review source
for `job.company` in a new tab (skip rendering if company is empty/looks like a
slug — best-effort, just use the company string):
- **GD** → `https://www.glassdoor.com/Search/results.htm?keyword=<enc company>`
- **L.fyi** → `https://www.levels.fyi/companies?search=<enc company>`
- **🔍** → `https://www.google.com/search?q=<enc company>+company+reviews`

Small muted pill links, `title` attributes from i18n. `encodeURIComponent` the
company. These are plain `<a target="_blank" rel="noopener">`.

## 7C. AI company reputation note

Extend the existing AI scoring (no new endpoint, no extra call):
- `src/app/api/ai-score/route.ts`: add `companyNote` to the JSON schema
  (`{ url, score, verdict, companyNote }`, all required in the item; make
  companyNote a string — model returns "" if unknown). Update the system
  prompt: after scoring fit, also return `companyNote` — ONE short sentence
  (Ukrainian) on the company's reputation/WLB/red flags **from general
  knowledge, approximate**; empty string if the company is unknown. Keep the
  existing profile/apiKey/uid logic unchanged.
- `src/components/JobsTable.tsx`: where the AI score badge already shows
  (title=verdict), if `aiScores[url]?.companyNote` exists, show a small «🏢»
  marker next to the score whose `title` is the companyNote (tooltip). Do not
  add a whole column for it — keep it attached to the AI badge to avoid clutter.
- Client already stores AiScore in localStorage `jobSearchBuilder.ai.v1`; the
  new field rides along automatically (it's the same object).

## i18n
Add to BOTH `uk.ts` and `en.ts` (parity verified): `jobs.col.reviews`,
`jobs.reviews.gd`, `jobs.reviews.levels`, `jobs.reviews.google` (used as link
`title`s), `jobs.reviews.gdShort` ("GD"), `jobs.reviews.levelsShort` ("L.fyi").
Keep the "🔍" as a literal.

## Verify
`npx tsc --noEmit` clean, `npm test` green, `npm run build` passes, uk/en key
parity. Do not run the dev server. Report files + deviations.
