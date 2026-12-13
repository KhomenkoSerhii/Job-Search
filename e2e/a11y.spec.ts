import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";
import { STATUS_KEY, THEME_KEY, seedStorage } from "./helpers";
import { demoSnapshot } from "../src/lib/demo/jobs";
import { statsReport } from "./fixtures/stats";

const PAGES = [
  { name: "inbox", url: "/?tab=inbox", pressed: "inbox" },
  { name: "board", url: "/?tab=board", pressed: "board" },
  { name: "search", url: "/?tab=search", pressed: "search" },
  { name: "monitor", url: "/?tab=monitor", pressed: "monitor" },
  { name: "search/jobs", url: "/?tab=search&view=jobs", pressed: "jobs" },
  { name: "search/threads", url: "/?tab=search&view=threads", pressed: "threads" },
] as const;
const THEMES = ["light", "dark"] as const;
const WCAG_TAGS = ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"];

const JOB_URL = "https://example.com/jobs/e2e-a11y";

async function expectNoViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).withTags(WCAG_TAGS).analyze();
  // One readable line per failing node, so CI output points at the element.
  const report = violations.flatMap((v) =>
    v.nodes.map((n) => `${v.id} (${v.impact}): ${n.target.join(" ")} — ${n.failureSummary?.split("\n")[1]?.trim() ?? v.help}`),
  );
  expect(report).toEqual([]);
}

for (const theme of THEMES) {
  test.describe(`${theme} theme`, () => {
    test.beforeEach(async ({ context }) => {
      await seedStorage(context, {
        [THEME_KEY]: { mode: theme, accent: "" },
        // One card so the Board renders its columns, not the empty state.
        [STATUS_KEY]: {
          [JOB_URL]: { status: "applied", ts: Date.now(), title: "A11y Frontend Engineer", company: "Acme", url: JOB_URL },
        },
      });
    });

    for (const { name, url, pressed } of PAGES) {
      test(`${name} has no WCAG A/AA violations`, async ({ page }) => {
        await page.goto(url);
        await expect(page.locator(`[data-tour-tab="${pressed}"]`)).toBeVisible();
        await expect(page.locator(`[data-tour-tab="${pressed}"]`)).toHaveAttribute("aria-pressed", "true");
        await page.waitForLoadState("networkidle");
        await expectNoViolations(page);
      });
    }

    test("Board job modal has no WCAG A/AA violations", async ({ page }) => {
      await page.goto("/?tab=board&view=kanban");
      await page.locator('[data-board-column="applied"]').getByText("A11y Frontend Engineer").click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expectNoViolations(page);
    });

    test("Resources dialog has no WCAG A/AA violations", async ({ page }) => {
      await page.goto("/?tab=inbox");
      await page.locator('[data-tour="resources"]').click();
      await expect(page.getByRole("dialog", { name: /Ресурси|Resources/ })).toBeVisible();
      await expectNoViolations(page);
    });

    test("Google view with the too-long warning has no WCAG A/AA violations", async ({ page }) => {
      await page.goto("/?tab=search&view=google");
      for (const name of ["Lever", "Greenhouse", "Workable", "Personio"]) {
        await page.locator("label").filter({ has: page.getByText(name, { exact: true }) }).getByRole("checkbox").click();
      }
      await expect(page.getByRole("alert").first()).toBeVisible();
      await expectNoViolations(page);
    });

    test("Settings modal has no WCAG A/AA violations", async ({ page }) => {
      await page.goto("/?tab=search&view=google");
      await page.locator('[data-tour="settings"]').click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expectNoViolations(page);
    });
  });
}

// The guest mode: no owner cookie, a guest visit; without a database the guest routes serve the demo data.
test.describe("guest demo data", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  for (const theme of THEMES) {
    for (const { name, url, pressed, text } of [
      { name: "inbox", url: "/?tab=inbox", pressed: "inbox", text: "Senior Frontend Engineer (React)" },
      { name: "monitor", url: "/?tab=monitor", pressed: "monitor", text: "джерел успішно читаються" },
    ] as const) {
      test(`${theme} ${name} shows demo data with no WCAG A/AA violations`, async ({ page, context }) => {
        await seedStorage(context, { [THEME_KEY]: { mode: theme, accent: "" } });
        expect((await page.request.post("/api/guest")).ok()).toBe(true);
        await page.goto(url);
        await expect(page.locator(`[data-tour-tab="${pressed}"]`)).toHaveAttribute("aria-pressed", "true");
        await expect(page.getByText(text).first()).toBeVisible();
        await page.waitForLoadState("networkidle");
        await expectNoViolations(page);
      });
    }
  }
});

// The «Статистика» panel with real-looking numbers (the test server has no database).
for (const theme of THEMES) {
  test(`${theme}: the Monitor statistics have no WCAG A/AA violations`, async ({ page, context }) => {
    await seedStorage(context, { [THEME_KEY]: { mode: theme, accent: "" } });
    // The Monitor needs a snapshot first; the later route (stats) takes precedence over the earlier one.
    await page.route("**/api/direct?**", (route) => route.fulfill({ json: { revision: 1, workerHeartbeat: null, lastScan: null } }));
    await page.route("**/api/direct", (route) => route.fulfill({ json: demoSnapshot() }));
    await page.route("**/api/direct/stats**", (route) => route.fulfill({ json: statsReport() }));
    await page.goto("/?tab=monitor");
    await expect(page.getByRole("heading", { name: "Статистика" })).toBeVisible();
    await expect(page.getByText("нових збігів за добу")).toBeVisible();
    await page.getByText("Таблиця по днях").click();
    await page.waitForLoadState("networkidle");
    await expectNoViolations(page);
  });
}
