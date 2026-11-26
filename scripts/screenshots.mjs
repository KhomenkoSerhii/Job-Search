// Takes portfolio screenshots of the live deployment for the README hero
// section. Run manually with:
//
//   npx playwright install chromium   (once, or use PLAYWRIGHT_CHANNEL=chrome)
//   node scripts/screenshots.mjs
//
// Optional env:
//   SCREENSHOT_URL      site to capture (default: the live Vercel deployment)
//   PLAYWRIGHT_CHANNEL  browser channel, e.g. "chrome" to use installed Chrome
//   DIRECT_OWNER_SECRET log in to the Direct tab so its screenshot shows the
//                       monitor instead of the login form (read from env only)
//
// Saves docs/screenshots/{google,jobs,board,direct}-{light,dark}.png at
// 1440x900 (8 files). Each tab is opened via ?tab=<id> with the theme and
// product-tour state seeded in localStorage. Safe to re-run any time the UI
// changes — just re-commit the updated PNGs.
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const SITE_URL = process.env.SCREENSHOT_URL || "https://job-search-ruddy-ten.vercel.app/";
const CHANNEL = process.env.PLAYWRIGHT_CHANNEL || undefined;
const OWNER_SECRET = process.env.DIRECT_OWNER_SECRET || "";
const OUT_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "docs",
  "screenshots",
);

const TABS = ["google", "jobs", "board", "direct"];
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
      const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
      // Seed storage before any page script runs so the theme applies on first
      // paint and the product tour stays closed.
      await context.addInitScript(
        ({ tourKey, themeKey, themeValue }) => {
          try {
            localStorage.setItem(tourKey, JSON.stringify({ completed: true }));
            localStorage.setItem(themeKey, JSON.stringify(themeValue));
          } catch {
            // Storage unavailable: the page still renders, just without the seed.
          }
        },
        { tourKey: TOUR_KEY, themeKey: THEME_KEY, themeValue: theme },
      );

      const page = await context.newPage();
      await page.emulateMedia({ reducedMotion: "reduce" });
      if (OWNER_SECRET) {
        // The login route sets the owner cookie on this context.
        const res = await context.request.post(new URL("/api/direct/login", SITE_URL).toString(), {
          data: { secret: OWNER_SECRET },
        });
        if (!res.ok()) throw new Error(`Direct login failed: HTTP ${res.status()}`);
      }

      for (const tab of TABS) {
        const url = new URL(SITE_URL);
        url.searchParams.set("tab", tab);
        await page.goto(url.toString(), { waitUntil: "networkidle" });
        if (tab === "direct" && OWNER_SECRET) {
          // The snapshot loads after first paint; wait for the monitor panel.
          await page.getByText("DIRECT WATCH").first().waitFor();
          await page.locator("article").first().waitFor({ timeout: 30000 });
        }
        await page.waitForTimeout(TRANSITION_MS);

        const file = `${tab}-${themeName}.png`;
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
