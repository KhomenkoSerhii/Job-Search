import { test, expect } from "@playwright/test";
import { TOUR_KEY } from "./helpers";

// No seedStorage here: this is a first visit, so the tour must start on its own.
// driver.js is loaded on demand, so this also covers the lazy import.
test("product tour starts on the first visit and stays closed after", async ({ page }) => {
  await page.goto("/?tab=search&view=google");
  const popover = page.locator(".driver-popover");
  await expect(popover).toBeVisible();
  // Right away, before the first step's animation ends: that used to close the tour without saving.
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

test("finishing the tour with the last button also saves it", async ({ page }) => {
  await page.goto("/?tab=search&view=google");
  const next = page.locator(".driver-popover-next-btn");
  await expect(next).toBeVisible();
  for (let i = 0; i < 20 && (await page.locator(".driver-popover").count()); i++) {
    await next.click();
    await page.waitForTimeout(450);
  }
  await expect(page.locator(".driver-popover")).toHaveCount(0);
  await expect.poll(() => page.evaluate((key) => JSON.parse(localStorage.getItem(key) ?? "{}"), TOUR_KEY)).toEqual({ completed: true });
});
