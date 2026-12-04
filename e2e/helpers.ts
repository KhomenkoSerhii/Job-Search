import type { BrowserContext } from "@playwright/test";

/** The test server's owner key (playwright.config.ts); tests start logged in with it. */
export const E2E_OWNER_SECRET = "e2e-owner-secret";
export const TOUR_KEY = "jobSearchBuilder.tour.v1";
export const STATUS_KEY = "jobSearchBuilder.status.v1";

// Seeds localStorage before any page script runs. The product tour is always
// marked completed so its overlay never covers the page.
export async function seedStorage(context: BrowserContext, entries: Record<string, unknown> = {}) {
  await context.addInitScript((items) => {
    try {
      // Only seed a fresh origin, so a reload keeps what the test changed.
      if (sessionStorage.getItem("e2e.seeded")) return;
      sessionStorage.setItem("e2e.seeded", "1");
      for (const [key, value] of Object.entries(items)) localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Storage unavailable: the page still renders, just without the seed.
    }
  }, { [TOUR_KEY]: { completed: true }, ...entries });
}
export const THEME_KEY = "jobSearchBuilder.theme";
