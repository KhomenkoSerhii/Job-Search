import AxeBuilder from "@axe-core/playwright";
import { test, expect, type Page } from "@playwright/test";
import { THEME_KEY, seedStorage } from "./helpers";

// The Inbox sits behind the owner login, so the API is mocked here.
const job = (id: string, extra = {}) => ({
  id, sourceId: "s", company: "Acme", title: `Frontend Engineer ${id}`, url: `https://example.com/${id}`, applyUrl: "", locations: ["Remote, Europe"],
  published: "2026-11-20", postedAt: "2026-11-20T00:00:00+00:00", firstSeen: "2026-12-01T10:00:00.000Z", role: "frontend", seniority: "senior",
  regions: ["europe"], openToUa: true, salary: null, stack: ["React", "TypeScript"], flags: [], remote: "remote", viewed: false, matchKind: "match", score: 71, ...extra,
});
const JOBS = [
  job("one", { salary: { min: 5000, max: 7000, currency: "USD", period: "month" }, flags: [{ kind: "location", evidence: "Must be based in the EU" }] }),
  job("two", { openToUa: null }),
  job("long", { title: "Frontend Engineer long title that is much wider than a phone screen for a fintech platform team" }),
  job("seen", { viewed: true }),
  // The whole score scale, so the contrast scan sees every colour.
  ...[25, 35, 45, 55, 67, 75, 85, 100].map((score) => job(`score${score}`, { score })),
  ...Array.from({ length: 18 }, (_, i) => job(`n${i}`, { matchKind: "skip", score: null })),
];

async function mockApi(page: Page) {
  await page.route("**/api/direct**", (route) => {
    const url = route.request().url();
    if (url.includes("/api/direct/inbox")) return route.fulfill({ json: { jobs: JOBS, nextCursor: null, counts: { matches: 20, engineering: 8, startups: 1 } } });
    if (url.includes("action=job")) {
      return route.fulfill({ json: { id: "one", description: "We build things.\n".repeat(60), match: { kind: "match", score: 71, reason: "React in the title", evidence: ["React 19 and TypeScript"] } } });
    }
    if (url.includes("action=version")) return route.fulfill({ json: { revision: 1 } });
    if (route.request().method() === "POST") return route.fulfill({ json: { ok: true } });
    return route.fulfill({ json: { revision: 1, sources: [], jobs: [], applications: [], lanes: { main: null, startups: null } } });
  });
}
const row = (page: Page, id: string) => page.getByRole("list", { name: "Вакансії" }).getByRole("button", { name: `Frontend Engineer ${id}` });
const details = (page: Page) => page.getByRole("region", { name: "Деталі вакансії" });

test("triage: keyboard selection, hide and undo", async ({ page, context }) => {
  await seedStorage(context);
  await mockApi(page);
  await page.goto("/?tab=inbox");
  await expect(details(page)).toContainText("React in the title");
  await page.keyboard.press("j");
  await expect(row(page, "two")).toHaveAttribute("aria-current", "true");
  await expect(details(page).getByRole("heading", { level: 2 })).toHaveText("Frontend Engineer two");
  await page.keyboard.press("h");
  await expect(row(page, "two")).toHaveCount(0);
  await page.getByRole("button", { name: "Повернути" }).click();
  await expect(row(page, "two")).toBeVisible();
});

test("phone: details open over the list", async ({ page, context }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await seedStorage(context);
  await mockApi(page);
  await page.goto("/?tab=inbox");
  await expect(details(page)).toBeHidden();
  // No row is wider than the screen, even with a long title.
  await expect(row(page, "long")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  await row(page, "two").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("Frontend Engineer two");
  await dialog.getByRole("button", { name: "Назад" }).click();
  await expect(dialog).toHaveCount(0);
});

for (const theme of ["light", "dark"] as const) {
  test(`${theme}: the Inbox has no WCAG A/AA violations`, async ({ page, context }) => {
    // «Усі», so a row with the «Переглянуто» label is scanned too.
    await seedStorage(context, { [THEME_KEY]: { mode: theme, accent: "" }, "jobSearchBuilder.inbox.filter.v1": { show: "all" } });
    await mockApi(page);
    await page.goto("/?tab=inbox");
    await expect(details(page)).toContainText("React in the title");
    await expect(row(page, "seen")).toContainText("Переглянуто");
    const { violations } = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
    expect(violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.target.join(" ")} — ${n.failureSummary}`))).toEqual([]);
  });
}

test("segments are in the URL and survive a reload; old links open their segment", async ({ page, context }) => {
  await seedStorage(context);
  await mockApi(page);
  await page.goto("/?tab=feed");
  const segment = (name: RegExp) => page.getByRole("group", { name: "Сегмент" }).getByRole("button", { name });
  await expect(segment(/Усі інженерні/)).toHaveAttribute("aria-pressed", "true");
  await segment(/Стартапи/).click();
  await expect(page).toHaveURL(/[?&]tab=inbox&view=startups$/);
  await page.reload();
  await expect(segment(/Стартапи/)).toHaveAttribute("aria-pressed", "true");
});

test("the loading skeleton has the same row height as the list", async ({ page, context }) => {
  await seedStorage(context);
  await mockApi(page);
  let release = () => {};
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.route("**/api/direct/inbox**", async (route) => { await gate; await route.fallback(); });
  await page.goto("/?tab=inbox");
  const skeleton = await page.locator('[aria-hidden="true"] > .card-surface').first().boundingBox();
  release();
  const real = await row(page, "two").boundingBox();
  expect(Math.abs(skeleton!.height - real!.height)).toBeLessThanOrEqual(1);
});
