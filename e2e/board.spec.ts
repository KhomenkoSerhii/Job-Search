import { test, expect, type Locator, type Page } from "@playwright/test";
import { STATUS_KEY, seedStorage } from "./helpers";

const JOB_URL = "https://example.com/jobs/e2e-frontend";
const TITLE = "E2E Frontend Engineer";

test.beforeEach(async ({ context }) => {
  await seedStorage(context, {
    [STATUS_KEY]: {
      [JOB_URL]: { status: "star", ts: Date.now(), title: TITLE, company: "Acme", url: JOB_URL },
    },
  });
});

const column = (page: Page, status: string) => page.locator(`[data-board-column="${status}"]`);

// dnd-kit's PointerSensor needs real pointer moves past its 5px activation
// distance, so drag with the mouse rather than locator.dragTo's single jump.
async function drag(page: Page, from: Locator, to: Locator) {
  const a = (await from.boundingBox())!;
  const b = (await to.boundingBox())!;
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(a.x + a.width / 2 + 10, a.y + a.height / 2, { steps: 3 });
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 12 });
  await page.mouse.up();
}

async function storedStatus(page: Page) {
  return page.evaluate(
    ([key, url]) => JSON.parse(localStorage.getItem(key) || "{}")[url]?.status,
    [STATUS_KEY, JOB_URL],
  );
}

test("dragging a card to another column changes its status", async ({ page }) => {
  await page.goto("/?tab=board&view=kanban");
  await expect(column(page, "star").getByText(TITLE)).toBeVisible();

  await drag(page, column(page, "star").getByText(TITLE), column(page, "applied"));

  await expect(column(page, "applied").getByText(TITLE)).toBeVisible();
  await expect(column(page, "star").getByText(TITLE)).toHaveCount(0);
  expect(await storedStatus(page)).toBe("applied");
  // A drag must not open the job modal.
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.reload();
  await expect(column(page, "applied").getByText(TITLE)).toBeVisible();
});

test("dropping a card outside any column leaves it in place", async ({ page }) => {
  await page.goto("/?tab=board&view=kanban");
  await drag(page, column(page, "star").getByText(TITLE), page.locator('[data-tour-tab="search"]'));

  await expect(column(page, "star").getByText(TITLE)).toBeVisible();
  expect(await storedStatus(page)).toBe("star");
});

test("clicking a card opens its details", async ({ page }) => {
  await page.goto("/?tab=board&view=kanban");
  await column(page, "star").getByText(TITLE).click();
  await expect(page.getByRole("dialog")).toBeVisible();
});
