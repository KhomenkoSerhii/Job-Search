import { test, expect } from "@playwright/test";
import { TOUR_KEY } from "./helpers";

// No seedStorage here: this is a first visit, so the tour must start on its own.
// driver.js is loaded on demand, so this also covers the lazy import.
test("product tour starts on the first visit and stays closed after", async ({ page }) => {
  await page.goto("/?tab=search&view=google");
  const popover = page.locator(".driver-popover");
  await expect(popover).toBeVisible();
  // Let the page settle first: an Escape in the first moments after load closes
  // the popover without saving completion (pre-existing, also on production).
  await page.waitForLoadState("networkidle");

  await page.keyboard.press("Escape");
  await expect(popover).toHaveCount(0);
  await expect
    .poll(() => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "{}"), TOUR_KEY))
    .toEqual({ completed: true });

  await page.reload();
  await expect(page.locator('[data-tour-tab="search"]')).toHaveAttribute("aria-pressed", "true");
  await page.waitForLoadState("networkidle");
  await expect(popover).toHaveCount(0);
});
