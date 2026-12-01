import { test, expect, type Page } from "@playwright/test";
import { seedStorage } from "./helpers";

const SECTIONS = ["inbox", "board", "search", "monitor"] as const;
const DEFAULT_VIEW: Record<string, string | undefined> = { inbox: "direct", board: "kanban", search: "google" };

const LEGACY = [
  ["google", "search", "google"],
  ["jobs", "search", "jobs"],
  ["threads", "search", "threads"],
  ["board", "board", "kanban"],
  ["apply", "board", "applications"],
  ["direct", "inbox", "direct"],
  ["startups", "inbox", "startups"],
  ["feed", "inbox", "feed"],
] as const;

test.beforeEach(async ({ context }) => {
  await seedStorage(context);
});

function collectPageErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  return errors;
}

const tabButton = (page: Page, id: string) => page.locator(`[data-tour-tab="${id}"]`);

for (const id of SECTIONS) {
  test(`?tab=${id} opens that section without runtime errors`, async ({ page }) => {
    const errors = collectPageErrors(page);
    await page.goto(`/?tab=${id}`);
    await expect(tabButton(page, id)).toBeVisible();
    await expect(tabButton(page, id)).toHaveAttribute("aria-pressed", "true");
    const view = DEFAULT_VIEW[id];
    if (view) {
      await expect(tabButton(page, view)).toBeVisible();
      await expect(tabButton(page, view)).toHaveAttribute("aria-pressed", "true");
    }
    await page.waitForLoadState("networkidle");
    expect(errors).toEqual([]);
  });
}

for (const [legacy, section, view] of LEGACY) {
  test(`legacy ?tab=${legacy} maps to ${section}/${view}`, async ({ page }) => {
    await page.goto(`/?tab=${legacy}`);
    await expect(tabButton(page, section)).toBeVisible();
    await expect(tabButton(page, section)).toHaveAttribute("aria-pressed", "true");
    await expect(tabButton(page, view)).toBeVisible();
    await expect(tabButton(page, view)).toHaveAttribute("aria-pressed", "true");
    await expect(page).toHaveURL(new RegExp(`[?&]tab=${section}&view=${view}$`));
  });
}

test("legacy ?tab=resources opens the Resources dialog", async ({ page }) => {
  await page.goto("/?tab=resources");
  await expect(page.getByRole("dialog", { name: /Ресурси|Resources/ })).toBeVisible();
  for (const id of ["inbox", "direct"]) {
    await expect(tabButton(page, id)).toBeVisible();
    await expect(tabButton(page, id)).toHaveAttribute("aria-pressed", "true");
  }
  await expect(page).toHaveURL(/[?&]tab=inbox&view=direct$/);
});

test("clicking sections and sub-views syncs ?tab= and ?view=", async ({ page }) => {
  await page.goto("/?tab=search&view=google");
  await tabButton(page, "board").click();
  await expect(tabButton(page, "board")).toBeVisible();
  await expect(tabButton(page, "board")).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/[?&]tab=board(&|$)/);
  await tabButton(page, "applications").click();
  await expect(tabButton(page, "applications")).toBeVisible();
  await expect(tabButton(page, "applications")).toHaveAttribute("aria-pressed", "true");
  await expect(page).toHaveURL(/[?&]tab=board&view=applications$/);
  await tabButton(page, "search").click();
  await tabButton(page, "jobs").click();
  await expect(page).toHaveURL(/[?&]tab=search&view=jobs$/);
  await expect(tabButton(page, "google")).toHaveAttribute("aria-pressed", "false");
  await tabButton(page, "monitor").click();
  await expect(page).toHaveURL(/[?&]tab=monitor(&|$)/);
});

test("an unknown ?tab= falls back to a real section", async ({ page }) => {
  await page.goto("/?tab=nope");
  await expect(page.locator('[data-tour-tab][aria-pressed="true"]:visible')).toHaveCount(2); // section + its sub-view
  for (const id of ["inbox", "direct"]) {
    await expect(tabButton(page, id)).toBeVisible();
    await expect(tabButton(page, id)).toHaveAttribute("aria-pressed", "true");
  }
  await expect(page).toHaveURL(/[?&]tab=inbox&view=direct$/);
});

test("Google view lists ATS platforms by site: operator", async ({ page }) => {
  await page.goto("/?tab=search&view=google");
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

test("Feed tab asks for the owner secret when logged out", async ({ page }) => {
  await page.goto("/?tab=feed");
  await expect(page.locator('input[type="password"]')).toBeVisible();
});

test("Monitor asks for the owner secret when logged out", async ({ page }) => {
  await page.goto("/?tab=monitor");
  await expect(page.locator('input[type="password"]')).toBeVisible();
});

test("market switch lives in the Jobs sidebar and toggles", async ({ page }) => {
  await page.goto("/?tab=search&view=jobs");
  const group = page.getByRole("group", { name: /^(Ринок|Market)$/ });
  await expect(group).toBeVisible();
  const buttons = group.getByRole("button");
  await expect(buttons).toHaveCount(2);
  const pressedBefore = await buttons.evaluateAll((els) => els.map((e) => e.getAttribute("aria-pressed")));
  expect(pressedBefore.filter((v) => v === "true")).toHaveLength(1);
  const idx = pressedBefore.indexOf("false");
  await buttons.nth(idx).click();
  await expect(buttons.nth(idx)).toHaveAttribute("aria-pressed", "true");
});
