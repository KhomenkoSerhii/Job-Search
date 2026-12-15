import { test, expect } from "@playwright/test";
import { seedStorage } from "./helpers";
import { demoSnapshot } from "../src/lib/demo/jobs";
import { statsReport } from "./fixtures/stats";
import { dayLabel, dayRange, kyivToday } from "../src/lib/direct/stats-series";

// «Статистика» → per-day charts, with mocked data (the test server has no database).
test("the statistics charts show a day on hover and the numbers in a table", async ({ page, context }) => {
  await seedStorage(context);
  await page.route("**/api/direct?**", (route) => route.fulfill({ json: { revision: 1, workerHeartbeat: null, lastScan: null } }));
  await page.route("**/api/direct", (route) => route.fulfill({ json: demoSnapshot() }));
  await page.route("**/api/direct/stats**", (route) => route.fulfill({ json: statsReport() }));
  await page.goto("/?tab=monitor");

  const found = page.locator("figure", { hasText: "Знайдено вакансій за день" });
  const readout = found.getByTestId("chart-readout");
  const days = dayRange(kyivToday(), 30);
  await expect(readout).toHaveText(`${dayLabel(days[29])}: 30 (стартапи 20, DOU 4, ATS 4, сайти 2)`);
  await expect(found.getByText(`Обрізано вгорі: ${dayLabel(days[10])} — 961.`)).toBeVisible();

  // Hover the first day (left edge of the plot, which starts 34 px in).
  await found.getByRole("img").hover({ position: { x: 36, y: 75 } });
  await expect(readout).toHaveText(`${dayLabel(days[0])}: 14 (стартапи 8, DOU 3, ATS 2, сайти 1)`);
  await page.mouse.move(0, 0);
  await expect(readout).toContainText(dayLabel(days[29]));

  await page.getByText("Таблиця по днях").click();
  const rows = page.getByRole("table").getByRole("row");
  await expect(rows).toHaveCount(31);
  await expect(rows.nth(1).getByRole("rowheader")).toHaveText(dayLabel(days[29]));

  await expect(page.getByText("144 з 145")).toBeVisible();
  await expect(page.locator("figure", { hasText: "Помилки перевірок за день" }).getByTestId("chart-readout")).toContainText("компанії 190 (14%), стартапи 70 (2%)");
});
