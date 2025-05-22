import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  // System Chrome locally so no browser download is needed; CI installs the bundled Chromium.
  use: { baseURL: "http://localhost:3000", channel: process.env.CI ? undefined : "chrome" },
  webServer: {
    command: "pnpm start",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
  },
});
