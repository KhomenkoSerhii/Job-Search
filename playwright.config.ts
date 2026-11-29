import { defineConfig, devices } from "@playwright/test";

// E2E tests against a production build. Run locally with:
//   npx playwright install chromium   (once)
//   npm run build && npm run test:e2e
// PLAYWRIGHT_CHANNEL=chrome switches to installed Chrome, but its workers can
// hang on teardown locally; the bundled Chromium (as in CI) does not.
const PORT = Number(process.env.E2E_PORT || 3100);

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "retain-on-failure",
    // The app honours prefers-reduced-motion, so tab transitions finish
    // instantly and element positions are stable when tests measure them.
    contextOptions: { reducedMotion: "reduce" },
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"], channel: process.env.PLAYWRIGHT_CHANNEL || undefined },
    },
  ],
  webServer: {
    command: `npm run start -- -p ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
