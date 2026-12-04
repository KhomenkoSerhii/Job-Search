import { createHmac } from "node:crypto";
import { defineConfig, devices } from "@playwright/test";
import { E2E_OWNER_SECRET } from "./e2e/helpers";

// E2E tests against a production build. Run locally with:
//   npx playwright install chromium   (once)
//   npm run build && npm run test:e2e
// PLAYWRIGHT_CHANNEL=chrome switches to installed Chrome, but its workers can
// hang on teardown locally; the bundled Chromium (as in CI) does not.
const PORT = Number(process.env.E2E_PORT || 3100);
// The whole app is behind the owner key (src/proxy.ts). The test server gets its own key and
// every test starts logged in, unless it clears storageState (see e2e/auth.spec.ts).
const ownerCookie = createHmac("sha256", E2E_OWNER_SECRET).update("direct-owner-v1").digest("hex");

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
    storageState: {
      cookies: [{ name: "direct_owner", value: ownerCookie, domain: "localhost", path: "/", expires: -1, httpOnly: true, secure: false, sameSite: "Strict" }],
      origins: [],
    },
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
    // Empty values win over .env: tests never reach the real database, AI or GitHub.
    env: {
      DIRECT_OWNER_SECRET: E2E_OWNER_SECRET,
      SUPABASE_URL: "",
      SUPABASE_SERVICE_ROLE_KEY: "",
      GROQ_API_KEY: "",
      GITHUB_DISPATCH_TOKEN: "",
      TELEGRAM_BOT_TOKEN: "",
    },
    timeout: 60_000,
  },
});
