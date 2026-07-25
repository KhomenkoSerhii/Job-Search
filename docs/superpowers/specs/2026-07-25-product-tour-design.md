# Product Tour (driver.js) - Design

Replace the compact 3-step onboarding checklist banner with an interactive,
guided product tour that highlights real UI elements.

## Motivation

`OnboardingBanner` renders a static checklist of 3 setup actions above the tabs.
It tracks progress but never shows the user *where* anything is or what the four
tabs actually do. A guided walkthrough that highlights live elements explains the
app in one pass and doubles as the "what is this?" entry point for returning users.

## Library choice: driver.js

`react-joyride` was the initial candidate but is unusable here: its peer range is
React 15-18, it is effectively unmaintained against React 19, and it has known
StrictMode issues. This project runs React 19.2.4 / Next 16.2.10 / Tailwind v4.

`driver.js` was chosen instead:

- ~5kb gzipped, no React peer dependency at all, so React 19 is a non-issue
- imperative API (`driver({steps}).drive()`) that wraps cleanly in one component
- ships plain CSS we can override with the project's existing CSS custom properties

Rejected alternatives: NextStepjs and Onborda (both pull in `framer-motion`/`motion`
for a feature that needs no animation library), Shepherd.js (~25kb+ and its own
styling system to fight).

## Architecture

### New files

**`src/lib/tour/steps.ts`**
Pure, framework-free step definitions. Exports `buildSteps(t)` returning driver.js
`DriveStep[]`, where `t` is the i18n translator. Steps whose anchor element is not
present in the DOM are filtered out. Being a pure function of `t` makes the step
list testable without mounting React.

**`src/components/ProductTour.tsx`**
`"use client"` component mounted once in `page.tsx`. It renders its own header
help button and owns everything tour-related, so `page.tsx` needs no ref plumbing
or callback props. Responsibilities:

- renders a `CircleQuestionMark` icon `Button` matching the existing header icon
  buttons (`variant="outline" size="icon"` + `rounded-full`), labelled
  `t("tour.start")`
- creates the driver.js instance lazily on first start and destroys it on unmount
- auto-starts on first visit when `jobSearchBuilder.tour.v1.completed` is unset,
  marking it completed on finish *or* dismiss so it never re-runs
- clicking the help button always replays the tour, ignoring the flag
- draws the step rail and fixes driver.js's focus target (see Presentation)

The component takes no props.

Two ordering hazards it has to work around, both verified in a real browser:

- **Language.** `I18nProvider` resolves the real language in its own effect, and
  child effects run *before* parent effects in React. Auto-starting synchronously
  would show an English-locale user the entire tour in Ukrainian. Auto-start is
  therefore deferred by a macrotask, and the translator is read through a ref so
  `start` stays referentially stable and the effect fires exactly once.
- **Focus.** driver.js focuses the first focusable child of the popover right
  after `onPopoverRender` returns, which is the close button - putting a focus
  ring on "×" on every step and making Enter dismiss the tour. Focus is moved to
  the primary action one frame later, so Enter advances instead.

### Anchoring strategy

`Tabs` renders every tab's content but hides inactive panels with the `hidden`
attribute, so those subtrees have zero layout size and driver.js cannot highlight
them. The tour therefore anchors **only to persistently visible chrome**: the tab
*buttons* in the tab bar, the header icon buttons, and the language switcher.
Steps that describe a tab explain it while highlighting its button rather than
switching panels, which keeps the tour readable and avoids layout thrash.

Nothing in the tour mutates application state - no tab switching, no modal
opening. The tour is purely additive narration over the existing chrome, which is
what keeps it simple and robust.

An earlier draft added a step highlighting the theme controls *inside* the
Settings modal. That was dropped deliberately: `SettingsModal` is a Radix `Dialog`
in modal mode, which sets `pointer-events: none` outside the dialog and traps
focus, while driver.js portals its popover into `document.body` - the tour card
would render but be unclickable. Theme and accent are mentioned in the copy of
the Settings step instead. No CSS workaround, no modal orchestration.

## Steps (8)

| # | Anchor | Content |
|---|--------|---------|
| 1 | none (centered) | Welcome, what the app is for |
| 2 | `[data-tour="lang"]` | UA/EN language switch |
| 3 | `[data-tour-tab="google"]` | Google tab - boolean search query builder |
| 4 | `[data-tour-tab="jobs"]` | Jobs tab - fetch + AI relevance scoring |
| 5 | `[data-tour-tab="board"]` | Board tab - kanban application tracking |
| 6 | `[data-tour-tab="resources"]` | Resources tab - job board directory |
| 7 | `[data-tour="settings"]` | Settings - candidate profile, Telegram bot, theme and accent live here |
| 8 | `[data-tour="feedback"]` | Feedback link, then finish |

All copy comes from `t("tour.*")` keys in both `uk.ts` and `en.ts`.

## Modified files

- **`src/app/page.tsx`** - drop `OnboardingBanner` and its two callback props;
  mount `<ProductTour />` in the header button group next to the Settings button;
  add `data-tour` attributes to the language switcher wrapper (`lang`), the
  Feedback link (`feedback`), and the Settings button (`settings`).
- **`src/components/Tabs.tsx`** - add `data-tour-tab={t.id}` to each tab button.
  Purely additive; no behaviour or style change.
- **`src/lib/i18n/uk.ts`, `src/lib/i18n/en.ts`** - add `tour.*` keys (title and
  description per step, plus `tour.next`, `tour.prev`, `tour.done`, `tour.start`
  for the help button's label and tooltip); remove the five `onboarding.*` keys.
- **`src/app/globals.css`** - import `driver.js/dist/driver.css` and override its
  popover styling to match the theme. See Presentation below.

## Deleted files

- **`src/components/OnboardingBanner.tsx`** - fully replaced. Its `useKeyPresent`
  helper is local to it and used nowhere else, so it goes too. `subscribeKey` in
  `useLocalStorage.ts` turned out to have had exactly one consumer - this banner -
  so that export is removed as well and its stale comment corrected. `notifyKey`
  stays; `SettingsModal` uses it.

Note: the old banner's completion tracking (profile saved / Telegram connected /
jobs cached) and its `/api/settings` fetch are intentionally *not* carried over.
The tour teaches the interface; it does not track setup progress. This is a
deliberate scope reduction agreed with the user, not an oversight.

## Presentation

driver.css ships hardcoded light colours in a cramped 15px box, so the popover is
rebuilt on the app's own tokens: `--card` surface, `--fg` title, `--muted` body,
`--border` hairlines, `--accent` on the primary action. No new typeface and no new
palette - the tour is a utility surface and should read as native to the product,
not as a guest widget. Both themes verified with rendered screenshots.

**Where driver.css is imported matters.** A component-level `import` lands in a
later CSS chunk than `globals.css`, so driver.css won overrides for every property
it also declares - silently reverting max-width, padding, radius and the popover
background (which would have shown as a white card in dark mode). The import
therefore lives in `globals.css`, above the overrides, making cascade order
explicit. Confirmed by reading computed styles in the browser, not by eye.

**Signature element: the step rail.** The default "1 of 8" progress text is
replaced by a rail of dots in which the current step stretches into an accent
pill. The tour is a genuine sequence, so position carries information worth
showing rather than counting. Built in `onPopoverRender`; the original text is
retained as a visually hidden label so screen readers still announce the number.

Behaviour details chosen for forgiveness: an overlay click advances rather than
closes, since closing also persists completion and a stray click would otherwise
retire the tour permanently. Highlighted elements stay interactive, so clicking a
tab during the tour does what the user expects.

Quality floor: focus rings on the popover controls, `prefers-reduced-motion`
honoured for the fade and the rail transition, and `max-width` clamped to
`calc(100vw - 32px)` so the card keeps a gutter at 375px instead of touching both
edges.

## Persistence

One new key, following the existing `jobSearchBuilder.*.vN` convention:

```
jobSearchBuilder.tour.v1 = { completed: true }
```

Written on finish and on dismiss (X / overlay click / Esc), read on mount to
decide auto-start. Manual replay via the help button ignores the flag.

## Error handling

- A step whose anchor is missing from the DOM is filtered out at build time
  rather than crashing driver.js, so a future refactor that removes an element
  degrades to a shorter tour.
- `localStorage` access goes through the existing `useLocalStorage` hook, which
  already wraps reads and writes in try/catch, matching every other key in the app.
- The tour never auto-starts server-side; `ProductTour` starts from an effect and
  guards on `typeof window`.

## Testing

`src/lib/__tests__/tour-steps.test.ts` (10 tests) covers the logic:

- `buildSteps` returns 8 steps with the expected selectors, keeps the welcome step
  anchorless, gives every anchored step a placement, and drops steps whose anchor
  is absent from the DOM
- every key the steps actually request exists in both dictionaries - collected by
  passing a recording translator, so the check cannot drift from the step list
- `tour.progress` keeps its `{{current}}`/`{{total}}` placeholders, which
  driver.js substitutes and the app's single-brace `interpolate` must not touch
- the replaced `onboarding.*` keys are gone from both dictionaries

This needed one devDependency, `jsdom`, used via a per-file
`@vitest-environment` docblock. The suite-wide config stays on `node`.

**No component test for `ProductTour`.** The project has no component-test
infrastructure at all, and adding one would mean Testing Library plus project-wide
vitest changes (jsdom environment, `.tsx` in `include`, a cleanup setup file) -
a shared-infrastructure decision beyond this feature. Its behaviour was instead
verified end to end in a real browser with Playwright: auto-start on first visit,
all 8 steps reachable to the Done button, the flag persisted as
`{"completed":true}`, auto-start correctly suppressed after completion, replay via
the help button, Enter advancing, and Escape closing. Both themes and a 375px
viewport were checked from rendered screenshots and computed styles.
