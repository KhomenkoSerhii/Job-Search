import { test, expect, type Page } from "@playwright/test";

// Mirrors TAB_IDS in src/app/page.tsx.
const TABS = ["google", "jobs", "direct", "startups", "apply", "board", "resources", "threads"] as const;

test.beforeEach(async ({ context }) => {
  // Keep the product tour closed so its overlay doesn't cover the page.
  await context.addInitScript(() => {
    try {
      localStorage.setItem("jobSearchBuilder.tour.v1", JSON.stringify({ completed: true }));
    } catch {
      // Storage unavailable: the tour may show, assertions below still hold.
    }
  });
});

function collectPageErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  return errors;
}

const tabButton = (page: Page, id: string) => page.locator(`[data-tour-tab="${id}"]`);

for (const id of TABS) {
  test(`?tab=${id} opens that tab without runtime errors`, async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.goto(`/?tab=${id}`);
    await expect(tabButton(page, id)).toHaveAttribute("aria-pressed", "true");
    await page.waitForLoadState("networkidle");
    expect(errors).toEqual([]);
  });
}

test("clicking a tab activates it and syncs ?tab=", async ({ page }) => {
  await page.goto("/?tab=google");
  for (const id of ["board", "resources", "jobs"]) {
    await tabButton(page, id).click();
    await expect(tabButton(page, id)).toHaveAttribute("aria-pressed", "true");
    await expect(page).toHaveURL(new RegExp(`[?&]tab=${id}(&|$)`));
  }
  await expect(tabButton(page, "google")).toHaveAttribute("aria-pressed", "false");
});

test("an unknown ?tab= falls back to a real tab", async ({ page }) => {
  await page.goto("/?tab=nope");
  await expect(page.locator('[data-tour-tab][aria-pressed="true"]')).toHaveCount(1);
});

test("Google tab lists ATS platforms by site: operator", async ({ page }) => {
  await page.goto("/?tab=google");
  await expect(page.getByText("site:jobs.ashbyhq.com").first()).toBeVisible();
  await expect(page.getByText("site:jobs.eu.lever.co").first()).toBeVisible();
  // DOU and Djinni were removed from the Google tab.
  await expect(page.getByText("site:dou.ua")).toHaveCount(0);
  await expect(page.getByText("site:djinni.co")).toHaveCount(0);
});

test("Direct tab asks for the owner secret when logged out", async ({ page }) => {
  await page.goto("/?tab=direct");
  const secret = page.locator('input[type="password"]');
  await expect(secret).toBeVisible();
  await expect(page.locator('button[type="submit"]')).toBeDisabled();
  await secret.fill("not-the-secret");
  await expect(page.locator('button[type="submit"]')).toBeEnabled();
});
