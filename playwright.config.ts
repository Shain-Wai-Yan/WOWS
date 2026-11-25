import { defineConfig } from "@playwright/test";

const baseURL = "https://localhost:3418";

export default defineConfig({
  testDir: "./e2e",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  workers: 1,
  use: {
    baseURL,
    ignoreHTTPSErrors: true,
    browserName: "chromium",
    launchOptions: { executablePath: process.env.WOWS_E2E_CHROMIUM },
    trace: "retain-on-failure",
  },
  webServer: {
    command: "node e2e/start-local.mjs",
    url: baseURL,
    ignoreHTTPSErrors: true,
    timeout: 180_000,
    reuseExistingServer: false,
  },
});
