// Screenshots of the /design gallery at 1440 wide, light and dark: the whole page and each section.
// Usage: node scripts/design-screens.mjs [out-dir] ; BASE_URL defaults to http://localhost:3000.
// The gallery needs no API, so a plain `pnpm start` is enough.
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const [out = "../../docs/screenshots/design-system"] = process.argv.slice(2);
const WIDTH = 1440;

const browser = await chromium.launch({ channel: process.env.CI ? undefined : "chrome" });
await mkdir(out, { recursive: true });
for (const scheme of ["light", "dark"]) {
  const context = await browser.newContext({
    baseURL: BASE,
    viewport: { width: WIDTH, height: 900 },
    colorScheme: scheme,
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  await page.goto("/design");
  await page.getByRole("heading", { name: "Design system", level: 1 }).waitFor();
  // The gallery scrolls inside the app shell; grow the viewport to its height so one shot holds it all.
  const height = await page.locator("main").evaluate((main) => main.firstElementChild.scrollHeight + 48);
  await page.setViewportSize({ width: WIDTH, height });
  await page.waitForTimeout(600);
  await page.screenshot({ path: `${out}/design-${WIDTH}-${scheme}.png` });
  for (const section of await page.locator("main section[id]").all()) {
    const id = await section.getAttribute("id");
    await section.screenshot({ path: `${out}/${id}-${scheme}.png` });
  }
  console.log(`design ${scheme}`);
  await context.close();
}
await browser.close();
