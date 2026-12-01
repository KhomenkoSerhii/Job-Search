import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";
import { STATUS_KEY, THEME_KEY, seedStorage } from "./helpers";

// Mirrors TAB_IDS in src/app/page.tsx.
const TABS = ["google", "jobs", "direct", "startups", "feed", "apply", "board", "resources", "threads"] as const;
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

    for (const id of TABS) {
      test(`${id} tab has no WCAG A/AA violations`, async ({ page }) => {
        await page.goto(`/?tab=${id}`);
        await expect(page.locator(`[data-tour-tab="${id}"]`)).toHaveAttribute("aria-pressed", "true");
        await page.waitForLoadState("networkidle");
        await expectNoViolations(page);
      });
    }

    test("Board job modal has no WCAG A/AA violations", async ({ page }) => {
      await page.goto("/?tab=board");
      await page.locator('[data-board-column="applied"]').getByText("A11y Frontend Engineer").click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expectNoViolations(page);
    });

    test("Settings modal has no WCAG A/AA violations", async ({ page }) => {
      await page.goto("/?tab=google");
      await page.locator('[data-tour="settings"]').click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expectNoViolations(page);
    });
  });
}
