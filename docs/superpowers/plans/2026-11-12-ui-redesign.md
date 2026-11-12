# UI Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Restyle the whole app into light "glass" / dark "bento" themes with a header theme toggle, put every action in the footer of the block it acts on, add a 3D depth transition between tabs and 3D tilt on cards — without changing behaviour.

**Architecture:** Theme = CSS tokens in `globals.css` (existing names kept, new ones added) driven by the existing `useTheme`. Shared building blocks live in `src/components/layout/` (`Panel`, `PanelFooter`, `StatTiles`, `TiltCard`/`useTilt`, `TabStage`, `MotionProvider`, `ThemeToggle`). Screens are migrated tab by tab onto those blocks. Motion uses the `motion` library with `LazyMotion` + `m.*`.

**Tech Stack:** Next.js 16.2 (App Router, client components), React 19.2, Tailwind CSS 4 (CSS-first `@theme`), shadcn/Radix UI, `motion@^14.12.0`, vitest 4 + jsdom, Playwright (screenshots).

**Spec:** `docs/superpowers/specs/2026-11-12-ui-redesign-design.md` — read it first.

## Global Constraints

- No behaviour change: same data flow, API calls, localStorage keys, `?tab=` URL sync, i18n keys (add new keys in both `src/lib/i18n/uk.ts` and `en.ts` only for new UI text such as the theme toggle label), product-tour anchors (`data-tour`, `data-tour-tab`) must stay on equivalent elements.
- All tabs stay mounted as today (Direct/Startups still mount only when active). Never unmount a tab to animate it.
- Dark/light CSS follows the existing three-block pattern in `globals.css`: `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) {…} }`, `:root[data-theme="dark"] {…}`, `:root[data-theme="light"] {…}`. Every new token is defined in all of them.
- Existing token names keep working (`--bg`, `--card`, `--fg`, `--muted`, `--border`, `--accent`, `--accent-fg`, `--accent-2`, `--accent-2-fg`, `--chip`, `--ok`).
- Motion: only `transform`, `opacity`, `filter` animate. `backdrop-filter` only on `Panel` and sticky footers. Respect `prefers-reduced-motion` (MotionConfig `reducedMotion="user"`, `useTilt` off, CSS keyframes wrapped in `@media (prefers-reduced-motion: no-preference)`).
- Tab transition: depth — outgoing to `translateZ(-260px) rotateX(18deg)`, blur 4px, opacity 0; incoming from `translateZ(220px) rotateX(-10deg)`, opacity 0 → rest; 450 ms, `cubic-bezier(.6,0,.2,1)`; perspective 1200px on the stage.
- Tilt: max 8°, lift 14px, spring back on leave; only with `(hover: hover) and (pointer: fine)`.
- List entrance: only the first 12 items of a list animate (fade-up, 30 ms stagger).
- Action rule: an action sits in the footer of the block it uses/changes; secondary actions left (`start`), primary right (`end`). Per-item actions stay on the item.
- Before writing client code that touches Next APIs, read `node_modules/next/dist/docs/` for the relevant guide (Next 16 has breaking changes).
- Tests: run only the test files you touch; the full pass (`npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build`) happens in the last task.
- Commit after each task; trailer `Co-Authored-By: <your model> <noreply@anthropic.com>`. Branch `feat/direct-monitor`. Do not push.

## File Structure

| File | Status | Responsibility |
|---|---|---|
| `package.json` | modify | add `motion` |
| `src/app/globals.css` | modify | tokens for glass/bento, body mesh, panel/card utilities, dialog depth keyframes, reduced-motion guards |
| `src/hooks/useTheme.ts` | modify | Neon preset; dark-mode default accent; `toggleMode()` helper |
| `src/components/layout/MotionProvider.tsx` | create | LazyMotion + MotionConfig |
| `src/components/layout/ThemeToggle.tsx` | create | sun/moon header toggle |
| `src/components/layout/Panel.tsx` | create | `Panel`, `PanelFooter` |
| `src/components/layout/StatTiles.tsx` | create | bento counters |
| `src/components/layout/useTilt.ts`, `TiltCard.tsx` | create | pointer tilt |
| `src/components/layout/TabStage.tsx` | create | depth transition over mounted tabs |
| `src/components/layout/Stagger.tsx` | create | first-12 list entrance |
| `src/components/layout/__tests__/*.test.tsx` | create | unit tests |
| `src/app/layout.tsx`, `src/app/page.tsx`, `src/components/Tabs.tsx`, `src/components/Footer.tsx`, `src/components/LegalPage.tsx` | modify | shell |
| `src/components/JobsTab.tsx`, `Filters.tsx`, `CompanyProbe.tsx`, `JobsTable.tsx` | modify | Jobs |
| `src/components/GoogleTab.tsx`, `ThreadsSearchTab.tsx` | modify | Google, Threads |
| `src/components/direct/*.tsx` | modify | Direct, Startups |
| `src/components/BoardTab.tsx`, `ResourcesTab.tsx` | modify | Board, Resources |
| `src/components/ui/dialog.tsx`, `SettingsModal.tsx`, `settings/*.tsx`, `JobModal.tsx`, `JobViewModal.tsx` | modify | modals |
| `scripts/screenshots.mjs` | modify | light/dark × 4 tabs |

---

### Task 1: Theme foundation, motion provider, theme toggle

**Model:** Sonnet. **Files:** `package.json`, `src/app/globals.css`, `src/hooks/useTheme.ts`, `src/components/settings/ThemeSection.tsx` (preset list only), create `src/components/layout/MotionProvider.tsx`, `src/components/layout/ThemeToggle.tsx`, `src/components/layout/__tests__/ThemeToggle.test.tsx`; modify `src/app/layout.tsx` (wrap body content in `MotionProvider`), `src/app/page.tsx` (add `ThemeToggle` to the header before the settings button), i18n (`theme.toggle.toLight`, `theme.toggle.toDark`).

**Interfaces — Produces:**
```ts
// useTheme.ts
export const NEON = "#a3e635";
export const ACCENT_PRESETS: {id;label;value}[]; // + { id: "neon", label: "Neon", value: NEON }
export const DEFAULT_THEME: ThemeSettings;        // { mode: "auto", accent: "" }  ("" = theme default)
export function effectiveAccent(theme: ThemeSettings, resolved: "light"|"dark"): string; // "" → light #4338ca / dark NEON
export function useTheme(): [ThemeSettings, setter, { resolved: "light"|"dark"; toggleMode: () => void }];
// toggleMode: resolved light → mode "dark", resolved dark → mode "light"
// MotionProvider.tsx
export function MotionProvider({ children }: { children: React.ReactNode }): JSX.Element;
// ThemeToggle.tsx
export function ThemeToggle(): JSX.Element; // button, aria-label from i18n, icon swap animated (m.span rotate/opacity), calls toggleMode
```
Existing saved themes with an explicit accent keep it in both modes (backward compatible: `apply()` uses `effectiveAccent`). `useTheme` callers that destructure two items keep working (third element is extra).

Tokens to add (both themes, exact values from the spec table): `--bg-mesh`, `--panel`, `--panel-border`, `--panel-blur`, `--panel-shadow`, `--card-bg`, `--glow`, `--accent-grad`; update `--bg`, `--card`, `--border`, `--chip`, `--muted`, `--fg` per theme so contrast ≥ 4.5:1 for body text. Body: `background: var(--bg-mesh), var(--bg); background-attachment: fixed;` plus `transition: background-color .2s, color .2s`. Utility classes in `@layer components`: `.panel` (bg `--panel`, border `--panel-border`, `backdrop-filter: blur(var(--panel-blur))`, shadow, radius 14px), `.card-surface` (`--card-bg`, border, radius 12px, hover glow).

- [ ] Step 1: `npm install motion@^14.12.0`.
- [ ] Step 2: Write `ThemeToggle.test.tsx` (jsdom, `react-dom/client` + `act`, wrap with `I18nProvider` and `MotionProvider`): clicking flips `document.documentElement.dataset.theme` from `light` to `dark` and back when starting from mode `light`; `aria-label` changes. Also a `useTheme` unit for `effectiveAccent`: `""` → `#4338ca` in light, `#a3e635` in dark; `"#db2777"` → same in both. Run → FAIL.
- [ ] Step 3: Implement tokens, hook changes, provider, toggle; add the Neon preset to the Theme settings section.
- [ ] Step 4: Run the test → PASS. `npx tsc --noEmit` clean for touched files.
- [ ] Step 5: Commit — `Add glass/bento theme tokens, motion provider and theme toggle`.

---

### Task 2: Layout building blocks

**Model:** Sonnet. **Files:** create `src/components/layout/{Panel.tsx, StatTiles.tsx, useTilt.ts, TiltCard.tsx, Stagger.tsx}` and tests `src/components/layout/__tests__/{Panel,useTilt,Stagger}.test.tsx`.

**Interfaces — Produces:**
```ts
export function Panel(props: {
  title: React.ReactNode; icon?: React.ReactNode; count?: number | string;
  collapsible?: boolean; defaultOpen?: boolean; open?: boolean; onOpenChange?: (o: boolean) => void;
  footer?: React.ReactNode; stickyFooter?: boolean; className?: string; bodyClassName?: string;
  children: React.ReactNode; "data-tour"?: string; id?: string;
}): JSX.Element;
export function PanelFooter(props: { start?: React.ReactNode; end?: React.ReactNode; className?: string }): JSX.Element;
export function StatTiles(props: { items: { label: React.ReactNode; value: React.ReactNode; tone?: "default" | "accent" | "ok" | "warn" }[]; className?: string }): JSX.Element;
export function useTilt<T extends HTMLElement>(ref: React.RefObject<T | null>, opts?: { max?: number; lift?: number }): void;
export function TiltCard(props: React.HTMLAttributes<HTMLDivElement> & { max?: number; lift?: number }): JSX.Element;
export function Stagger(props: { children: React.ReactNode[]; limit?: number /*12*/; step?: number /*0.03*/; as?: "div" | "ul" | "tbody"; className?: string }): JSX.Element;
```
- `Panel`: `<section class="panel">` → header row (title small-caps 13px semibold muted like today's `h2`, optional icon, count badge, chevron button when `collapsible` with `aria-expanded`) → body (height-animated with `AnimatePresence` + `m.div` when collapsible) → footer. `stickyFooter`: footer `position: sticky; bottom: 12px; z-index: 5` with `--panel` background + blur and a top fade.
- `PanelFooter`: flex row, `justify-between`, wraps on small screens, dashed top border `--border`, gap 8px.
- `useTilt`: on `pointermove` set `transform: perspective(700px) rotateX(..) rotateY(..) translateZ(lift)` from pointer position (max ±`max`), on `pointerleave` animate back (CSS transition .35s `cubic-bezier(.2,.8,.2,1)`). Does nothing when `matchMedia('(prefers-reduced-motion: reduce)').matches` or not `matchMedia('(hover: hover) and (pointer: fine)').matches`. Cleans up listeners.
- `Stagger`: wraps the first `limit` children in `m.*` with `initial {opacity:0,y:8}` → `animate {opacity:1,y:0}` delays `i*step`; the rest render plain; animation only on first mount (not on re-render).

- [ ] Step 1: Tests: Panel renders title/count/footer start+end, collapses (body hidden, `aria-expanded=false`); useTilt sets a non-empty `style.transform` on pointermove when matchMedia is stubbed to allow, and leaves it empty under reduced motion and under `hover: none`; Stagger renders all children and only the first `limit` inside motion wrappers (assert via a `data-stagger` attribute). Run → FAIL.
- [ ] Step 2: Implement. Step 3: Run → PASS. Step 4: Commit — `Add Panel, StatTiles, tilt and stagger building blocks`.

---

### Task 3: App shell, tabs and depth transition

**Model:** Sonnet. **Files:** create `src/components/layout/TabStage.tsx` + test; modify `src/components/Tabs.tsx`, `src/app/page.tsx`, `src/components/Footer.tsx`, `src/components/LegalPage.tsx`.

**Interfaces — Produces:** `TabStage({ tabs: TabDef[]; active: string })` — renders every tab in a `m.div` wrapper inside a `relative` stage with `perspective: 1200px`; inactive wrappers get `hidden` once their exit animation completes; the incoming one animates from the depth-in pose; during the transition the outgoing one is `position:absolute; inset:0` on top of the incoming flow so the page height follows the incoming tab. Rapid switching: the newest target wins; previous outgoing wrappers are hidden immediately. `Tabs` keeps its props and `data-tour-tab`, renders the pill rail and delegates content to `TabStage`.

- [ ] Step 1: TabStage test (jsdom; stub `matchMedia` reduced motion so transitions are instant): all tab contents are in the DOM; only the active one is not `hidden` after switching; a stateful child in tab A keeps its state after switching to B and back.
- [ ] Step 2: Implement `TabStage`; restyle `Tabs`: rail = `.panel` pill row (`rounded-full p-1`), each tab a pill button; active pill background via an `m.span layoutId="tab-pill"` using `--accent-grad`, text `--accent-fg`. Horizontal scroll on narrow screens stays.
- [ ] Step 3: Header in `page.tsx`: title + subtitle on the left, controls on the right (lang switch, feedback, `ThemeToggle`, settings, tour) restyled as a `.panel` pill group; keep every `data-tour`. Footer and LegalPage use `.panel` surfaces and tokens.
- [ ] Step 4: Run TabStage test → PASS. Commit — `Restyle app shell and tabs with depth transition`.

---

### Task 4: Jobs tab

**Model:** Sonnet. **Files:** `src/components/JobsTab.tsx`, `Filters.tsx`, `CompanyProbe.tsx`, `JobsTable.tsx`.

Map today's sections (read the file; the "companies/sources" accordion, `Filters`, the "results" block at ~line 648) onto `Panel`s:
- **Sources** panel (the companies textarea, packs, formats note, boards, `CompanyProbe`): footer `start` = pack buttons + CompanyProbe's "Find ATS" trigger (CompanyProbe keeps its input in the body; its button moves to the footer via a prop or by rendering the input in the body and the button in `PanelFooter` — keep its behaviour), `end` = "⚡ Load" (moved from results). Keep the accordion collapse behaviour via `Panel collapsible` with the same default open state.
- **Filters** panel: presets + "Reset" (if Filters has a reset; if not, only presets) in the footer.
- **Results** panel with `stickyFooter`: footer `start` = view select, clear selection, shown count, sync status; `end` = "✨ AI score". The status line (`statusLine`) stays directly under the panel header.
- `JobsTable`: desktop table rows get hover lift (`translateY(-1px)` + background `--chip`), table wrapper uses `.card-surface`; mobile cards use `.card-surface`; wrap the first 12 rows/cards with `Stagger` (`as="tbody"` for the table).
- [ ] Verify: `npx vitest run src/components` (whatever tests exist for these files) and `npx tsc --noEmit`. Commit — `Move Jobs actions into block footers and restyle`.

---

### Task 5: Google and Threads tabs

**Model:** Haiku. **Files:** `src/components/GoogleTab.tsx`, `src/components/ThreadsSearchTab.tsx`. Each `h2`-titled section in GoogleTab (lines ~254, 343, 380, 468) becomes a `Panel`; "Open all" (line ~384) goes to the queries panel footer `end`; other buttons follow the action rule. Threads: the search panel's link buttons go to its footer (`end` = first/primary link, `start` = the rest). Verify `npx tsc --noEmit`; commit — `Restyle Google and Threads tabs with block footers`.

---

### Task 6: Direct and Startups

**Model:** Sonnet. **Files:** `src/components/direct/{DirectTab,StartupsTab,DirectJobCards,FullScanPanel,TickLog,DirectLogin}.tsx`, `src/app/globals.css` (`.direct-job-card` rules adapt to tokens).
- DirectTab hero block → `Panel` "DIRECT WATCH" with `StatTiles` (the four counters) and footer: `start` = notifications toggle, «Вийти»; `end` = monitoring toggle, «Перевірити зараз». The explanatory copy and issue counts stay in the body; `TickLog` becomes its own collapsible `Panel` (default closed).
- `FullScanPanel` renders a `Panel` with start/pause/resume in the footer.
- View switcher (Вакансії/Джерела/Заявки/CV) stays as a segmented control using the same pill style as the main tabs (no depth transition needed inside Direct).
- Profile view: the candidate form `Panel` footer `end` = «Зберегти дані»; CV `Panel` footer `end` = upload.
- `DirectJobCards`: each card in `TiltCard` + `.card-surface`, first 12 in `Stagger`; per-card actions stay on the card.
- StartupsTab mirrors the same structure; «Оновити список» goes to the list panel footer.
- Verify: `npx vitest run src/components/direct` and `npx tsc --noEmit`. Commit — `Restyle Direct and Startups with panels, tiles and tilt cards`.

---

### Task 7: Board and Resources

**Model:** Sonnet. **Files:** `src/components/BoardTab.tsx`, `src/components/ResourcesTab.tsx`.
- Board: `AnalyticsStrip` → `StatTiles`; columns use `.panel`; `BoardCard` wrapped in `TiltCard` (keep @dnd-kit drag working: apply tilt only when not dragging — pass `max={0}` while `isDragging`); «+ Add job» moves into a `Panel` footer around the board; empty state inside that panel.
- Resources: categories → `Panel`s; `ResourceCard` uses `TiltCard` + `.card-surface`; top actions (lines ~128–137) go to the relevant panel footer.
- Verify `npx tsc --noEmit`; commit — `Restyle Board and Resources with tiles and tilt cards`.

---

### Task 8: Modals

**Model:** Sonnet. **Files:** `src/components/ui/dialog.tsx`, `src/app/globals.css`, `src/components/SettingsModal.tsx`, `src/components/settings/*.tsx`, `src/components/JobModal.tsx`, `src/components/JobViewModal.tsx`.
- `DialogContent`: `.panel` surface; add `@keyframes dialog-in/out` (scale .96→1, translateY 8px→0, opacity; 220 ms) applied via `data-[state=open]`/`closed` classes, inside `@media (prefers-reduced-motion: no-preference)`; overlay gets a light blur.
- Settings: each section (`ProfileSection`, `TelegramSection`, `ThemeSection`, `HelpSection`) renders as a `Panel`; its save/test/connect buttons go to `PanelFooter end`, secondary ones to `start`.
- JobModal / JobViewModal: footer row with primary bottom-right, secondary bottom-left.
- Verify `npx vitest run src/components` (settings tests if any), `npx tsc --noEmit`. Commit — `Restyle modals with panel sections and depth open animation`.

---

### Task 9: Screenshots script

**Model:** Haiku. **Files:** `scripts/screenshots.mjs`. Capture `google`, `jobs`, `board`, `direct` tabs (via `?tab=`) in light and dark (set `localStorage["jobSearchBuilder.theme"]` to `{"mode":"light","accent":""}` / `"dark"` before load), files `docs/screenshots/<tab>-<theme>.png`; keep `SCREENSHOT_URL` override; wait for the tab transition (600 ms) before each shot; disable motion with `page.emulateMedia({ reducedMotion: 'reduce' })`. Commit — `Capture light and dark screenshots of the main tabs`.

---

### Task 10: Verification (controller)

- [ ] `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build` — all clean.
- [ ] Run the app locally (`npm run dev`), `SCREENSHOT_URL=http://localhost:3000/ node scripts/screenshots.mjs`, inspect every screenshot; click through all tabs in both themes; check tab switching keeps Jobs results; check reduced motion (Playwright `reducedMotion: 'reduce'`) shows no 3D; check product tour starts and highlights its anchors.
- [ ] Final whole-branch review on the most capable model.
