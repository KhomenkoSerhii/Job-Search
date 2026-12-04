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

test("a deleted card stays deleted after a reload, even when the cloud still has it", async ({ page }) => {
  const entry = { status: "star", ts: Date.now() - 60_000, title: TITLE, company: "Acme", url: JOB_URL };
  let pushed: { statuses?: Record<string, unknown>; removed?: Record<string, number> } | null = null;
  await page.route("**/api/state", async (route) => {
    if (route.request().method() === "PUT") {
      pushed = route.request().postDataJSON();
      return route.fulfill({ json: { enabled: true } });
    }
    // Another device's copy that has not seen the removal yet.
    return route.fulfill({ json: { enabled: true, statuses: { [JOB_URL]: entry }, seen: [], favourites: {}, removed: {} } });
  });
  await page.goto("/?tab=board&view=kanban");
  await column(page, "star").getByText(TITLE).click();
  const remove = page.getByRole("dialog").getByRole("button", { name: /Видалити|Підтвердити|Delete|Confirm/ });
  await remove.click();
  await remove.click();
  await expect(column(page, "star").getByText(TITLE)).toHaveCount(0);
  await expect.poll(() => pushed?.removed?.[JOB_URL] ?? 0).toBeGreaterThan(0);
  expect(pushed!.statuses).not.toHaveProperty([JOB_URL]);

  await page.reload();
  await page.waitForLoadState("networkidle");
  await expect(page.locator('[data-tour-tab="board"]')).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText(TITLE)).toHaveCount(0);
});

test("a card from the Inbox shows the vacancy: match, salary, flags and description", async ({ page }) => {
  await page.route("**/api/direct?action=job**", (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.get("url") !== JOB_URL) return route.fulfill({ status: 404, json: { error: "Вакансію не знайдено" } });
    return route.fulfill({ json: {
      id: "j1", sourceId: "s", company: "Acme", title: TITLE, url: JOB_URL, applyUrl: "", locations: ["Remote, Europe"], remote: "remote",
      published: "2026-11-20", firstSeen: "2026-12-01T10:00:00.000Z", lastSeen: "2026-12-04T10:00:00.000Z", updatedAt: "2026-12-04T10:00:00.000Z",
      isNew: false, closed: false, viewed: false, flags: [{ kind: "location", evidence: "Must be based in the EU" }],
      match: { kind: "match", score: 79, technologies: ["React"], evidence: ["3+ years with React"], reason: "React / Next.js frontend-роль" },
      role: "frontend", seniority: "senior", regions: ["europe"], openToUa: true, salary: { min: 5000, max: 7000, currency: "USD", period: "month" },
      stack: ["React", "TypeScript"], description: "We build payments.\nYou will own the web app.",
    } });
  });
  await page.goto("/?tab=board");
  await column(page, "star").getByText(TITLE).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("region", { name: "Про вакансію" })).toBeVisible();
  await expect(dialog).toContainText("React / Next.js frontend-роль");
  await expect(dialog).toContainText("79/100");
  await expect(dialog).toContainText("USD 5k–7k / міс");
  await expect(dialog).toContainText("Обмеження локації");
  await expect(dialog).toContainText("You will own the web app.");
  // The vacancy's own description replaces the empty free-text field.
  await expect(dialog.getByRole("textbox", { name: /Опис вакансії|Job description/ })).toHaveCount(0);
  // A manual card still has the free-text description.
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: /Додати вакансію|Add job/ }).first().click();
  await expect(page.getByRole("dialog").getByRole("textbox", { name: /Опис вакансії|Job description/ })).toBeVisible();
});

test("a card that the Inbox does not know says so", async ({ page }) => {
  await page.route("**/api/direct?action=job**", (route) => route.fulfill({ status: 404, json: { error: "Вакансію не знайдено" } }));
  await page.goto("/?tab=board");
  await column(page, "star").getByText(TITLE).click();
  await expect(page.getByRole("dialog")).toContainText("Деталей цієї вакансії немає у «Вхідних».");
});
