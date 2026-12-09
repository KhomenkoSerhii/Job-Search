import AxeBuilder from "@axe-core/playwright";
import { test, expect } from "@playwright/test";
import { createHmac } from "node:crypto";
import { E2E_OWNER_SECRET, THEME_KEY, seedStorage } from "./helpers";

const ownerCookie = (secret: string) => createHmac("sha256", secret).update("direct-owner-v1").digest("hex");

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
  await page.getByRole("button", { name: "Увійти", exact: true }).click();
  await expect(page.getByRole("alert").filter({ hasText: "Невірний секрет" })).toBeVisible();
  await key.fill(E2E_OWNER_SECRET);
  await page.getByRole("button", { name: "Увійти", exact: true }).click();
  await expect(page).toHaveURL(/\?tab=search&view=google$/);
  await expect(page.locator('[data-tour-tab="google"]')).toHaveAttribute("aria-pressed", "true");
});

test("the login page never sends you to another site", async ({ page }) => {
  await page.goto("/login?next=//evil.example/x");
  await page.getByLabel("Ключ доступу").fill(E2E_OWNER_SECRET);
  await page.getByRole("button", { name: "Увійти", exact: true }).click();
  await expect(page).toHaveURL(/^http:\/\/localhost:\d+\/(\?.*)?$/);
});

test("an old login cookie for /api/direct next to the current one does not lock you out", async ({ page, context }) => {
  // Before the whole app was locked, the login cookie lived on /api/direct; the browser sends it first there.
  await context.addCookies([
    { name: "direct_owner", value: "0".repeat(64), domain: "localhost", path: "/api/direct" },
    { name: "direct_owner", value: ownerCookie(E2E_OWNER_SECRET), domain: "localhost", path: "/" },
  ]);
  const version = await page.request.get("/api/direct?action=version");
  expect(version.status()).not.toBe(401);
  await page.goto("/?tab=monitor");
  await page.waitForLoadState("networkidle");
  await expect(page).not.toHaveURL(/\/login/);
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

test("a guest gets the vacancies, read only, and nothing else", async ({ page, context }) => {
  // The product tour would cover the banner's exit button; it has its own test.
  await seedStorage(context);
  await page.goto("/login?next=/?tab=inbox");
  await page.getByRole("button", { name: "Увійти як гість" }).click();
  await expect(page).not.toHaveURL(/\/login/);
  await expect(page.getByLabel("Гостьовий режим")).toContainText("лише перегляд");
  await expect(page.getByLabel("Гостьовий режим")).toContainText(/залишилось \d+:\d\d/);
  // Reads of the Inbox and Monitor come from the guest routes (with no database here: the demo data).
  const inbox = await page.request.get("/api/direct/inbox?segment=matches");
  expect(inbox.status()).toBe(200);
  expect(inbox.headers()["x-guest"]).toBe("1");
  const snapshot = await page.request.get("/api/direct");
  expect(snapshot.headers()["x-guest"]).toBe("1");
  // Everything else is refused.
  for (const [method, path] of [["POST", "/api/direct"], ["GET", "/api/state"], ["POST", "/api/jobs"], ["GET", "/api/settings"], ["POST", "/api/cover-letter"], ["POST", "/api/direct/tick"]] as const) {
    const r = await page.request.fetch(path, { method, data: method === "GET" ? undefined : {} });
    expect(r.status(), `${method} ${path}`).toBe(403);
  }
  await page.getByLabel("Гостьовий режим").getByRole("button", { name: "Вийти" }).click();
  await expect(page).toHaveURL(/\/login/);
});

test("a guest whose time ran out lands on the login page with the reason", async ({ page, context }) => {
  await seedStorage(context);
  await context.addCookies([{ name: "jsb_guest", value: "1", domain: "localhost", path: "/" }]);
  await page.goto("/?tab=inbox");
  await expect(page).toHaveURL(/\/login\?.*guest=expired/);
  await expect(page.getByRole("status")).toContainText("Гостьові 10 хвилин закінчилися");
});
