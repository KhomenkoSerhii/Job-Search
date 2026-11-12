# UI redesign: glass / bento themes, block actions, depth transitions

## Goal
A modern look for the whole app with motion, without changing what the app does:
- light theme "glass", dark theme "bento", switchable from the header;
- every action button lives in the footer of the block it acts on;
- tabs change with a 3D "depth" transition; cards tilt in 3D under the pointer.

Scope: the app shell (header, tabs, first-steps strip, footer), all seven tabs
(Google, Jobs, Direct, Startups, Board, Resources, Threads), the modals
(settings, job edit `JobModal`, job view `JobViewModal`, Direct job dialog) and
the legal pages (`/privacy`, `/terms`). Behaviour, data flow, API calls, i18n
keys' meaning, `?tab=` URL sync, localStorage keys and product-tour anchors
(`data-tour`) stay as they are.

## Decisions (agreed with the owner)
- Light = **glass** (option A of the style screen), dark = **bento** (option B).
- Actions in the **block footer** (option B of the actions screen). For long
  result lists the footer is **sticky** to the bottom of the viewport while the
  list is in view, so actions never end up below hundreds of rows.
- Tab transition: **depth** — the old tab recedes (translateZ ≈ −260 px,
  rotateX ≈ 18°, blur 4 px, fade out) while the new one approaches from
  translateZ ≈ +220 px to rest; ~450 ms, ease `cubic-bezier(.6,0,.2,1)`.
- **3D card tilt** under the pointer: on board cards, Direct/Startups job
  cards and resource cards. The Jobs tab is a table on desktop: rows get a
  hover highlight and lift, not tilt (its mobile cards are touch-only, where
  tilt is off anyway).
- Animation library: **`motion`** (`motion@^14.12.0`, formerly framer-motion),
  loaded with `LazyMotion` + `domAnimation` features and the `m.*` components to
  keep the bundle small.

## Theme system
`src/app/globals.css` keeps the existing token names (`--bg`, `--card`, `--fg`,
`--muted`, `--border`, `--accent`, `--accent-fg`, `--accent-2`, `--chip`,
`--ok`) so every existing class keeps working, and adds:

| Token | Light (glass) | Dark (bento) |
|---|---|---|
| `--bg` | `#eef2ff` | `#0b0b12` |
| `--bg-mesh` | two radial gradients (indigo `#c7d2fe` top-left, teal `#99f6e4` bottom-right) | none |
| `--panel` | `rgba(255,255,255,.6)` | `#14141f` |
| `--panel-border` | `rgba(255,255,255,.9)` | `#23233a` |
| `--panel-blur` | `14px` | `0` |
| `--panel-shadow` | `0 10px 30px rgba(30,27,75,.08)` | `none` |
| `--card` (opaque; used by existing `bg-(--card)`, popovers, sticky headers) | `#ffffff` | `#17172a` |
| `--card-bg` (background shorthand for cards) | `var(--card)` | `linear-gradient(160deg,#1c1c30,#12121c)` |
| `--glow` | `0 22px 40px rgba(30,27,75,.22)` | `0 0 0 1px var(--accent), 0 18px 40px color-mix(in srgb, var(--accent) 18%, transparent)` |
| `--accent` default | `#4338ca` | `#a3e635` (lime; the "neon" preset) |
| `--accent-grad` | `var(--accent)` | `linear-gradient(90deg, var(--accent), #22d3ee)` |

- The body background is `var(--bg-mesh), var(--bg)` fixed to the viewport.
- Accent presets in Settings → Theme keep working in both themes. A new preset
  "Neon" (`#a3e635`) is added and becomes the dark-mode default; light keeps
  indigo as default. If the owner picked a custom accent, it is used in both.
- `useTheme` keeps `mode: auto | light | dark`. A new header control
  `ThemeToggle` (sun/moon, animated icon swap) cycles light ↔ dark and writes
  `mode`; "auto" stays available in Settings.
- Contrast: text on `--accent` uses the existing `contrastFg()`; lime gets dark
  text. Body text contrast ≥ 4.5:1 in both themes.

## Building blocks (new, `src/components/layout/`)
- `Panel` — `{ title, icon?, count?, collapsible?, defaultOpen?, footer?, stickyFooter?, className?, children, "data-tour"? }`.
  Renders header (title in the current small-caps style, optional count badge,
  optional collapse chevron), body, and `footer`. Collapse animates height
  (motion `AnimatePresence`). Uses `--panel*` tokens.
- `PanelFooter` — `{ start?: ReactNode; end?: ReactNode }`: secondary actions
  left, primary action right, dashed top border. With `stickyFooter` the footer
  is `position: sticky; bottom: 12px` with a translucent backdrop.
- `StatTiles` — bento tiles `{ items: {label, value, tone?}[] }` with big
  numbers; used for Direct and Board counters.
- `TiltCard` — wrapper that applies the pointer tilt (via `useTilt`).
- `useTilt(ref, { max = 8, lift = 14 })` — pointer → rotateX/rotateY within
  ±`max`°, translateZ `lift` px, spring back on leave. No-op when
  `prefers-reduced-motion: reduce` or `(hover: none)`; tilt applies only while
  hovered (no idle transforms).
- `TabStage` — renders every tab's content and keeps all of them mounted
  (today `Tabs` hides inactive tabs with `hidden`, which preserves loaded jobs,
  form state and scroll; that must not regress). On tab change it animates the
  outgoing and incoming wrappers with motion (`animate` on `m.div`, not
  mount/unmount): both are visible and stacked during the ~450 ms transition,
  then the outgoing one gets `hidden`. Rapid clicks cancel the running
  transition and start from the current state. Direct/Startups keep their
  existing "mount only when active" behaviour.
- `MotionProvider` — `LazyMotion features={domAnimation}` +
  `MotionConfig reducedMotion="user"`, mounted once in `src/app/layout.tsx`.

`Tabs` (existing) gets the new look: pill tabs on a translucent rail, active
pill uses `--accent-grad`, a shared-layout indicator slides between pills.

## Action placement (per screen)
Rule: an action goes in the footer of the block whose content it uses or
changes. Per-item actions (star, applied, hide, open, delete…) stay on the item.

- **Jobs:** "Sources" panel footer — start: company packs, "Find ATS"; end:
  "⚡ Load". "Filters" panel footer — start: "Reset"; end: presets.
  "Results" panel (sticky footer) — start: view select, clear selection, shown
  count / sync status; end: "✨ AI score".
- **Google:** queries panel footer — end: "Open all"; per-query open stays on
  the row.
- **Direct:** monitoring panel (stats as `StatTiles`) footer — start:
  notifications toggle, logout; end: monitoring on/off, "Check now". Full-scan
  panel footer — start/pause/resume. Sources panel: per-row actions stay.
  Profile: "Save details" and CV upload in the form panel footer.
- **Startups:** same as Direct's full-scan and list panels; "Refresh list" in
  the list panel footer.
- **Board:** stats as `StatTiles`; "+ Add job" in the board panel footer.
- **Resources / Threads:** category or search panels with their actions in
  footers.
- **Settings modal:** each section is a `Panel`; save/test/connect actions in
  the section footer.
- **Job edit / view modals:** primary action bottom-right, secondary bottom-left.

## Motion
- Tab change: depth transition (above). The new tab's first panels fade-up with
  a 40 ms stagger.
- Lists: the first 12 cards of a list fade-up with a 30 ms stagger on mount;
  later rows and re-renders don't animate (no per-row motion components beyond
  12, so the 700-line JobsTable stays fast).
- Modals: open from depth (scale .96 → 1, translateY 8 px → 0, fade, 220 ms);
  close reversed. Radix dialogs keep their `data-state` CSS animations
  (tw-animate-css) — the depth effect is new keyframes in `globals.css`
  applied to `DialogContent`, not motion components.
- Hover: buttons lift 1 px; cards tilt (`TiltCard`); dark theme cards gain
  `--glow` on hover.
- Theme toggle: icon rotates/morphs; colours change with a 200 ms
  `transition: background-color, color, border-color`.
- Reduced motion: `MotionConfig reducedMotion="user"` turns transforms into
  opacity-only; `useTilt` disables itself; CSS transitions keep colour fades
  only.
- Performance: only `transform`/`opacity`/`filter` animate; `backdrop-filter`
  only on `Panel`s and the sticky footer, never on list cards.

## Testing
- Unit (vitest + jsdom, existing setup): `Panel` renders title, count, footer
  start/end, collapses; `useTilt` sets a transform on pointer move and does
  nothing under reduced motion / hover:none; `TabStage` renders only the
  active tab after the transition; `ThemeToggle` flips `mode`.
- Existing tests keep passing (no behaviour change).
- `scripts/screenshots.mjs`: also capture dark theme and the Direct tab
  (`google`, `jobs`, `board`, `direct` × light/dark) against a local URL via
  `SCREENSHOT_URL`.
- Final pass: `npm test`, `npm run lint`, `npx tsc --noEmit`, `npm run build`,
  then a live look at every tab in both themes (run the app, screenshots).

## Out of scope
- New features, copy rewrites, routing changes.
- The Direct backend (separate spec, done).
