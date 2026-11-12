# Task 3 report
- New `layout/TabStage.tsx` (+ TabDef type, re-exported from Tabs): all tabs mounted, depth transition via motion variants (exit/active/parked), outgoing tab absolute inset-0 + pointer-events none, `hidden` after exit completes, newest target wins, overflowX clip only while leaving, reduced motion = instant opacity switch (useReducedMotion).
- Tabs: `.panel` pill rail; sliding pill is an `m.span` animated with `x` from the active button's offsetLeft (width set via style, snaps) — no layoutId, MotionProvider stays on domAnimation, no bundle cost. Uses --accent-grad / --accent-fg. `data-tour-tab` kept.
- page.tsx: controls group in a `.panel` pill; icon buttons now ghost; all data-tour kept. Footer/LegalPage use `.panel`.
- Tests: TabStage test (2) pass; layout + tour-steps 28 pass; tsc and eslint clean.
- Concern: header title/subtitle layout unchanged; transition not visually verified in a browser.

## Fix report (review issues)
1. Rest-state containing blocks: variants now animate independent motion values (`z`, `rotateX`, `opacity`) and `filter` uses "none" at rest (blur(4px) only on exit), so the settled active panel computes `transform: none; filter: none`. The stage `perspective: 1200` is applied only while a transition runs (outgoing present or enter animation not yet complete, tracked via onAnimationComplete "active"/"exit").
2. Tests: `TabStage.motion.test.tsx` (new) runs with matchMedia reduce=false and real timers (jsdom runs motion's rAF loop; waits 900 ms): mid-transition both panels visible, perspective 1200; after completion outgoing hidden, active transform/filter empty/none, stage perspective cleared; rapid A->B->C hides A at once, B leaving + C visible. Separate file because motion caches the reduced-motion flag per module, so it cannot be flipped within one file. Real animation, no mocks.
3. Outgoing panel gets `inert` and `aria-hidden="true"` while leaving; asserted in the motion test.
Commands: `npx vitest run src/components/layout src/lib/__tests__/tour-steps.test.ts` -> 7 files, 31 tests passed; `npx tsc --noEmit` clean; `npx eslint src/components src/app` clean.
