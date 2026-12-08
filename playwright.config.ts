import { defineConfig, devices } from "@playwright/test";

const port = process.env.E2E_CLIENT_PORT ?? process.env.E2E_API_PORT ?? "5174";
const baseURL = `http://127.0.0.1:${port}`;

export default defineConfig({
  testDir: "./tests",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "list",
  use: {
    baseURL,
    trace: "retain-on-failure",
  },
  webServer: {
    command: "npm start",
    url: `${baseURL}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      MOCK_DISCOVERY: "true",
      MOCK_WEATHER: "true",
      DATABASE_PATH: ":memory:",
      INTEGRATION_ENV_PATH: "./test-results/runtime/integrations.env",
      WALLPAPER_DIRECTORY: "./test-results/runtime",
      HOST: "127.0.0.1",
      PORT: port,
    },
  },
  projects: [
    {
      name: "desktop-chromium",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: "tablet-chromium",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 768, height: 1024 },
      },
    },
    {
      name: "mobile-chromium",
      use: {
        ...devices["Pixel 7"],
        viewport: { width: 390, height: 844 },
        deviceScaleFactor: 1,
      },
    },
    {
      name: "ultrawide-chromium",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 3440, height: 1440 },
      },
    },
    {
      name: "fullhd-chromium",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1920, height: 1080 },
      },
    },
  ],
});
