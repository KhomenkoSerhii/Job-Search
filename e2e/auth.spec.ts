import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "@playwright/test";
import { E2E_OWNER_SECRET, THEME_KEY } from "./helpers";

// Logged out: no owner cookie.
test.use({ storageState: { cookies: [], origins: [] } });

test("without the key every page goes to the login page and no app code or data is served", async ({ page, request }) => {
  for (const path of ["/", "/?tab=inbox", "/terms", "/privacy"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/login(\?|$)/);
    await expect(page.getByLabel("Ключ доступу")).toBeVisible();
    // Nothing of the app itself is on the page.
    await expect(page.locator("[data-tour-tab]")).toHaveCount(0);
  }
  for (const path of ["/api/state", "/api/jobs", "/api/settings", "/api/direct", "/api/direct/inbox", "/api/cover-letter"]) {
    const r = await request.get(path, { maxRedirects: 0 });
    expect(r.status(), path).toBe(401);
  }
  const html = await request.get("/", { maxRedirects: 0 });
  expect(html.status()).toBe(307);
  expect(await html.text()).not.toContain("data-tour-tab");
});

test("a wrong key is refused; the right one opens the page you asked for", async ({ page }) => {
  await page.goto("/?tab=search&view=google");
  const key = page.getByLabel("Ключ доступу");
  await key.fill("not-the-key");
  await page.getByRole("button", { name: "Увійти" }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Невірний секрет" })).toBeVisible();
  await key.fill(E2E_OWNER_SECRET);
  await page.getByRole("button", { name: "Увійти" }).click();
  await expect(page).toHaveURL(/\?tab=search&view=google$/);
  await expect(page.locator('[data-tour-tab="google"]')).toHaveAttribute("aria-pressed", "true");
});

test("the login page never sends you to another site", async ({ page }) => {
  await page.goto("/login?next=//evil.example/x");
  await page.getByLabel("Ключ доступу").fill(E2E_OWNER_SECRET);
  await page.getByRole("button", { name: "Увійти" }).click();
  await expect(page).toHaveURL(/^http:\/\/localhost:\d+\/(\?.*)?$/);
});

test("a forged cookie does not open the app", async ({ page, context }) => {
  await context.addCookies([{ name: "direct_owner", value: "0".repeat(64), domain: "localhost", path: "/" }]);
  await page.goto("/");
  await expect(page).toHaveURL(/\/login/);
});

for (const mode of ["light", "dark"] as const) {
  test(`${mode}: the login page has no WCAG A/AA violations`, async ({ page, context }) => {
    await context.addInitScript(([key, value]) => localStorage.setItem(key, value), [THEME_KEY, JSON.stringify({ mode, accent: "" })]);
    await page.goto("/login");
    await expect(page.getByLabel("Ключ доступу")).toBeVisible();
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")}`))).toEqual([]);
  });
}
