// Takes the README screenshots. Run against a local production build that uses the
// real Supabase data, so the Board's demo cards never reach the deployment's KV sync:
//
//   npm run build && npm run start -- -p 3101        (with .env)
//   SCREENSHOT_URL=http://localhost:3101 node --env-file=.env scripts/screenshots.mjs
//
// Env:
//   SCREENSHOT_URL      site to capture (default: http://localhost:3101)
//   PLAYWRIGHT_CHANNEL  browser channel, e.g. "chrome" to use installed Chrome
//   DIRECT_OWNER_SECRET the owner key: the whole app is behind it
//
// Saves docs/screenshots/{inbox,search,board,monitor}-{light,dark}.png at 1440x900.
// The Board shows made-up demo cards, never the owner's own; the Inbox shows its
// default «Нові» view, so no viewed marks; the Monitor keeps its CV panel closed.
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const SITE_URL = process.env.SCREENSHOT_URL || "http://localhost:3101/";
const CHANNEL = process.env.PLAYWRIGHT_CHANNEL || undefined;
const OWNER_SECRET = process.env.DIRECT_OWNER_SECRET || "";
const OUT_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "docs",
  "screenshots",
);

const SHOTS = [
  { name: "inbox", query: "?tab=inbox&view=matches", ready: (page) => page.locator("[data-inbox-row]").first().waitFor({ timeout: 30000 }) },
  { name: "search", query: "?tab=search&view=google", ready: (page) => page.getByText("site:jobs.ashbyhq.com").first().waitFor() },
  { name: "board", query: "?tab=board", ready: (page) => page.locator("[data-board-column]").first().waitFor() },
  { name: "monitor", query: "?tab=monitor", ready: (page) => page.getByRole("heading", { name: "Монітор" }).first().waitFor({ timeout: 30000 }) },
];
const STATUS_KEY = "jobSearchBuilder.status.v1";
const DAY = 86_400_000;
// Made-up cards: the owner's real Board stays private.
const DEMO_BOARD = Object.fromEntries(
  [
    ["star", "Senior Frontend Engineer", "Northwind Labs"],
    ["star", "React Developer (Remote, EU)", "Bluefin Health"],
    ["star", "AI Product Engineer", "Quanta Works"],
    ["applied", "Senior React Engineer", "Harbor Payments"],
    ["applied", "Full-Stack Engineer, TypeScript", "Lumen Analytics"],
    ["screening", "Frontend Engineer, Design Systems", "Pinecrest"],
    ["interview", "Senior Software Engineer, Web", "Orbit Travel"],
    ["rejected", "Frontend Developer", "Cedar Logistics"],
  ].map(([status, title, company], i) => {
    const url = `https://example.com/jobs/${i + 1}`;
    return [url, { status, title, company, url, ts: Date.now() - i * DAY }];
  }),
);
const THEMES = {
  light: { mode: "light", accent: "" },
  dark: { mode: "dark", accent: "" },
};
const TOUR_KEY = "jobSearchBuilder.tour.v1";
const THEME_KEY = "jobSearchBuilder.theme";
// Let the tab transition finish before capturing.
const TRANSITION_MS = 600;

async function main() {
  await mkdir(OUT_DIR, { recursive: true });

  const browser = await chromium.launch({ channel: CHANNEL });
  try {
    for (const [themeName, theme] of Object.entries(THEMES)) {
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: "uk-UA" });
      // Seed storage before any page script runs so the theme applies on first
      // paint and the product tour stays closed.
      await context.addInitScript(
        ({ tourKey, themeKey, themeValue, statusKey, board }) => {
          try {
            localStorage.setItem(tourKey, JSON.stringify({ completed: true }));
            localStorage.setItem(themeKey, JSON.stringify(themeValue));
            localStorage.setItem(statusKey, JSON.stringify(board));
          } catch {
            // Storage unavailable: the page still renders, just without the seed.
          }
        },
        { tourKey: TOUR_KEY, themeKey: THEME_KEY, themeValue: theme, statusKey: STATUS_KEY, board: DEMO_BOARD },
      );

      const page = await context.newPage();
      await page.emulateMedia({ reducedMotion: "reduce" });
      if (!OWNER_SECRET) throw new Error("DIRECT_OWNER_SECRET is required: the whole app is behind it");
      // The login route sets the owner cookie on this context.
      const res = await context.request.post(new URL("/api/direct/login", SITE_URL).toString(), {
        data: { secret: OWNER_SECRET },
      });
      if (!res.ok()) throw new Error(`Login failed: HTTP ${res.status()}`);

      for (const shot of SHOTS) {
        await page.goto(new URL(shot.query, SITE_URL).toString(), { waitUntil: "networkidle" });
        await shot.ready(page);
        await page.waitForTimeout(TRANSITION_MS);
        const file = `${shot.name}-${themeName}.png`;
        await page.screenshot({ path: path.join(OUT_DIR, file) });
        console.log(`saved ${file}`);
      }

      await context.close();
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
