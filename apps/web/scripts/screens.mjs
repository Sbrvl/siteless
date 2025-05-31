// Screenshots of every screen at 1440 and 390 wide, light and dark, against a running stack.
// Usage: node scripts/screens.mjs <out-dir> [name-filter] ; BASE_URL defaults to http://localhost:3000.
// Shots show the stack as it is: against a demo stack they carry the Sample data tag, so the README
// never passes recorded data off as a live run.
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const [out = "screens", only = ""] = process.argv.slice(2);
const SIZES = { 1440: { width: 1440, height: 900 }, 390: { width: 390, height: 844 } };

const json = (body) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
const hang = () => new Promise(() => {});
const LIMITS = { run_max_usd: 1, run_max_queries: 150, serper_rps: 5 };

async function firstRun(page, niche) {
  const runs = await (await page.request.get(`${BASE}/api/runs`)).json();
  return runs.find((run) => run.niche.toLowerCase() === niche && run.leads > 0) ?? runs[0];
}

/** name, then a function that takes the page to the state to capture. */
const SHOTS = [
  [
    "home-empty",
    async (page) => {
      await page.route("**/api/runs?**", (route) => route.fulfill(json([])));
      await page.goto("/");
    },
  ],
  ["home", async (page) => page.goto("/")],
  [
    "home-error-key",
    async (page) => {
      await page.route("**/api/health", (route) =>
        route.fulfill(
          json({ mode: "live", keys: { serper: true, llm: false }, limits: LIMITS, version: "0.1.0" }),
        ),
      );
      await page.goto("/");
    },
  ],
  [
    "plan-loading",
    async (page) => {
      await page.route("**/api/plans", hang);
      await page.goto("/plan?niche=plumber&where=Montreal");
      await page.waitForTimeout(1600);
    },
  ],
  ["plan", async (page) => page.goto("/plan?niche=plumber&where=Montreal")],
  ["plan-error", async (page) => page.goto("/plan?niche=astronaut&where=Mars")],
  ["run-map", async (page) => page.goto(`/runs/${(await firstRun(page, "plumber")).id}?view=map`)],
  ["run-table", async (page) => page.goto(`/runs/${(await firstRun(page, "plumber")).id}?view=table`)],
  [
    "run-table-selected",
    async (page) => {
      await page.goto(`/runs/${(await firstRun(page, "plumber")).id}?view=table`);
      const boxes = page.locator("tbody").getByRole("checkbox");
      await boxes.nth(0).click();
      await boxes.nth(1).click();
      await boxes.nth(3).click();
    },
  ],
  [
    "place-card",
    async (page) => {
      await page.goto(`/runs/${(await firstRun(page, "plumber")).id}?view=map`);
      await page.getByRole("list", { name: "Leads" }).getByRole("button").first().click();
    },
  ],
  [
    "run-empty",
    async (page) => {
      const runs = await (await page.request.get(`${BASE}/api/runs`)).json();
      const empty = runs.find((run) => run.leads === 0 && run.status === "done");
      await page.goto(`/runs/${empty?.id ?? runs[0].id}`);
    },
  ],
  ["runs", async (page) => page.goto("/runs")],
  ["settings", async (page) => page.goto("/settings")],
  [
    "palette",
    async (page) => {
      await page.goto("/");
      await page.waitForLoadState("networkidle");
      await page.keyboard.press("ControlOrMeta+k");
      await page.getByRole("dialog", { name: "Command palette" }).waitFor();
    },
  ],
];

const browser = await chromium.launch({ channel: process.env.CI ? undefined : "chrome" });
await mkdir(out, { recursive: true });
for (const [name, go] of SHOTS) {
  if (only && !name.includes(only)) continue;
  for (const [width, viewport] of Object.entries(SIZES)) {
    for (const scheme of ["light", "dark"]) {
      const context = await browser.newContext({
        baseURL: BASE,
        viewport,
        colorScheme: scheme,
        deviceScaleFactor: width === "390" ? 2 : 1,
        reducedMotion: "reduce",
      });
      const page = await context.newPage();
      try {
        await go(page);
        await page.waitForLoadState("networkidle", { timeout: 5000 }).catch(() => {});
        await page.waitForTimeout(1200);
        await page.screenshot({ path: `${out}/${name}-${width}-${scheme}.png` });
        console.log(`${name}-${width}-${scheme}`);
      } catch (error) {
        console.log(`skip ${name}-${width}-${scheme}: ${error.message.split("\n")[0]}`);
      }
      await context.close();
    }
  }
}
await browser.close();
