// Takes portfolio screenshots of the live deployment for the README hero
// section. Run manually with:
//
//   npx playwright install chromium   (once)
//   node scripts/screenshots.mjs
//
// Saves docs/screenshots/{google,jobs,board}.png at 1440x900. Safe to re-run
// any time the UI changes — just re-commit the updated PNGs.
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";

const SITE_URL = process.env.SCREENSHOT_URL || "https://job-search-ruddy-ten.vercel.app/";
const OUT_DIR = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "..",
  "docs",
  "screenshots",
);

async function main() {
  await mkdir(OUT_DIR, { recursive: true });

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

  await page.goto(SITE_URL, { waitUntil: "networkidle" });
  await page.screenshot({ path: path.join(OUT_DIR, "google.png") });
  console.log("saved google.png");

  // Tab buttons render with an emoji + label (e.g. "⚡ Jobs" / "⚡ Вакансії").
  await page.getByRole("button", { name: /⚡/ }).click();
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: path.join(OUT_DIR, "jobs.png") });
  console.log("saved jobs.png");

  await page.getByRole("button", { name: /🗂️/ }).click();
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: path.join(OUT_DIR, "board.png") });
  console.log("saved board.png");

  await browser.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
