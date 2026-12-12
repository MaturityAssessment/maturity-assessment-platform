import { defineConfig, devices } from "@playwright/test";

const origin = "http://127.0.0.1:3187";

export default defineConfig({
  testDir: "./tests/browser",
  fullyParallel: true,
  workers: 2,
  forbidOnly: Boolean(process.env.CI),
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: `${origin}/filipevm/`,
    trace: "retain-on-failure",
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : undefined,
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "yarn next dev --hostname 127.0.0.1 --port 3187",
    url: `${origin}/filipevm/login`,
    timeout: 120_000,
    reuseExistingServer: false,
    env: {
      ASSESSMENT_BROWSER_TESTS: "1",
      NEXT_PUBLIC_API_URL: origin,
      NEXT_PUBLIC_TOKEN: "assessment_test_token",
      NEXT_PUBLIC_REFRESH_TOKEN: "assessment_test_refresh_token",
    },
  },
});
