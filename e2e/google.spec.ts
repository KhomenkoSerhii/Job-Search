import { test, expect, type Page } from "@playwright/test";
import { seedStorage } from "./helpers";

test.beforeEach(async ({ context }) => {
  await seedStorage(context);
});

// Query rows link to Google; Bing/DDG links sit next to them.
const googleLinks = (page: Page) => page.locator('a[href^="https://www.google.com/search"]');
const platformCheckbox = (page: Page, name: string) =>
  page.locator("label").filter({ has: page.getByText(name, { exact: true }) }).getByRole("checkbox");

test("keywords typed in the form end up in the Google query", async ({ page }) => {
  await page.goto("/?tab=search&view=google");
  // Defaults: Ashby is selected and a combined query row is shown.
  await expect(googleLinks(page).first()).toContainText("site:jobs.ashbyhq.com");

  await page.locator("textarea").first().fill('"rust engineer"');
  const query = googleLinks(page).first();
  await expect(query).toContainText('"rust engineer"');
  await expect(query).not.toContainText("react developer");

  const href = await query.getAttribute("href");
  const q = new URL(href!).searchParams.get("q");
  expect(q).toContain("site:jobs.ashbyhq.com");
  expect(q).toContain('"rust engineer"');
});

test("selecting a platform adds its sites to the query and persists", async ({ page }) => {
  await page.goto("/?tab=search&view=google");
  const lever = platformCheckbox(page, "Lever");
  await expect(lever).toHaveAttribute("aria-checked", "false");

  await lever.click();
  await expect(lever).toHaveAttribute("aria-checked", "true");
  // Lever has two domains, ORed in one group.
  await expect(
    googleLinks(page).filter({ hasText: "(site:jobs.lever.co OR site:jobs.eu.lever.co)" }).first(),
  ).toBeVisible();

  await page.reload();
  await expect(platformCheckbox(page, "Lever")).toHaveAttribute("aria-checked", "true");
});

test("deselecting every platform leaves no query rows", async ({ page }) => {
  await page.goto("/?tab=search&view=google");
  await platformCheckbox(page, "Ashby").click();
  await expect(googleLinks(page)).toHaveCount(0);
});

// The page is prerendered at build time, so a build-day date in the HTML would not match the visit day.
test("opening the app days after the build causes no hydration error", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.clock.setFixedTime(new Date(Date.now() + 3 * 86_400_000));
  await page.goto("/?tab=search&view=google");
  // The default filter is 3 days, so the link starts from the build day.
  await expect(googleLinks(page).first()).toContainText(`after:${new Date().toISOString().slice(0, 10)}`);
  expect(errors).toEqual([]);
});

test("a search over many platforms is split into queries that keep every filter", async ({ page }) => {
  await page.goto("/?tab=search&view=google");
  for (const name of ["Lever", "Greenhouse", "Workable", "Personio", "LinkedIn"]) await platformCheckbox(page, name).click();
  const parts = googleLinks(page).filter({ hasText: / OR site:/ }).filter({ hasText: "jobs.ashbyhq.com" });
  await expect(parts.first()).toContainText("after:");
  await expect(page.getByText(/ 1\/[2-9]$/)).toBeVisible();
  for (const text of await googleLinks(page).allInnerTexts()) {
    expect(text.split(/\s+/).length).toBeLessThanOrEqual(32);
    expect(text).toContain("after:");
  }
});

test("opening many searches at once asks first", async ({ page, context }) => {
  await page.goto("/?tab=search&view=google");
  await page.getByText(/Один запит по всіх вибраних|One query/).first().click();
  for (const name of ["Lever", "Greenhouse", "Workable", "Personio", "LinkedIn"]) await platformCheckbox(page, name).click();
  let message = "";
  page.once("dialog", (d) => { message = d.message(); void d.dismiss(); });
  await page.getByRole("button", { name: /Відкрити пошук|Open/ }).first().click();
  expect(message).toContain("6");
  expect(context.pages()).toHaveLength(1);
});

test("the keywords label stays on one line", async ({ page }) => {
  await page.goto("/?tab=search&view=google");
  const box = await page.getByText(/Ключові слова \(|Keywords \(/).first().boundingBox();
  expect(box!.height).toBeLessThan(24);
});
