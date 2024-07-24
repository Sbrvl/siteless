import { defineConfig } from "@playwright/test";

const baseURL = `http://localhost:${process.env.PORT ?? 3000}`;

export default defineConfig({
  testDir: "./e2e",
  // e2e/stack needs the API, worker and Postgres running (the e2e-stack CI job); E2E_STACK=1 enables it.
  testIgnore: process.env.E2E_STACK ? [] : ["stack/**"],
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  // System Chrome locally so no browser download is needed; CI installs the bundled Chromium.
  use: { baseURL, channel: process.env.CI ? undefined : "chrome" },
  webServer: {
    command: "pnpm start",
    url: baseURL,
    reuseExistingServer: !process.env.CI,
  },
});
