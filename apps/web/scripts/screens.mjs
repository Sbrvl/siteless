// Screenshots of every screen at 1440 and 390 wide, light and dark, against a running stack.
// Usage: node scripts/screens.mjs <out-dir> [name-filter] ; BASE_URL defaults to http://localhost:3000.
// Shots show the stack as it is: against a demo stack they carry the Sample data tag, so the README
// never passes recorded data off as a live run.
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const [out = "screens", only = ""] = process.argv.slice(2);
const SIZES = { 1440: { width: 1440, height: 900 }, 390: { width: 390, height: 844 } };

async function openPitch(page) {
  await runPage(page);
  await firstRow(page).getByRole("heading").getByRole("button").click();
  await page.getByRole("tab", { name: "Pitch" }).click();
}

/** The pitch tab with a draft on the channel: drafts one through the real API when none exists yet. */
async function drafted(page, channel) {
  await openPitch(page);
  await page.getByRole("radio", { name: channel }).click();
  const draft = page.getByRole("button", { name: "Draft pitch" });
  const card = page.getByRole("article", { name: channel === "Email" ? "Email" : "Call script" });
  await draft.or(card).waitFor();
  if (await draft.isVisible()) await draft.click();
  await card.waitFor();
  // Show the end of the draft: its source note and the Copy, mail and Redraft actions.
  await page.getByRole("button", { name: "Redraft" }).scrollIntoViewIfNeeded();
}

const json = (body) => ({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
const hang = () => new Promise(() => {});

async function firstRun(page, niche) {
  const runs = await (await page.request.get(`${BASE}/api/runs`)).json();
  return runs.find((run) => run.niche.toLowerCase() === niche && run.leads > 0) ?? runs[0];
}

async function runPage(page, query = "") {
  await page.goto(`/?run=${(await firstRun(page, "plumber")).id}${query}`);
  // Keys only work once the page has hydrated and the results are in.
  await page.waitForLoadState("networkidle");
  await page.getByRole("list", { name: "Results" }).waitFor();
}
const firstRow = (page) => page.getByRole("list", { name: "Results" }).getByRole("listitem").first();
const EMPTY_PAGE = { places: [], next_cursor: null, counts: { total: 0, presence: {}, status: {} } };

/** name, then a function that takes the page to the state to capture. */
const SHOTS = [
  [
    "explore-empty",
    async (page) => {
      await page.route("**/api/places?**", (route) => route.fulfill(json(EMPTY_PAGE)));
      await page.goto("/");
    },
  ],
  ["explore", async (page) => page.goto("/")],
  [
    "explore-free-mode",
    async (page) => {
      await page.route("**/api/health", async (route) => {
        const health = await (await route.fetch()).json();
        await route.fulfill(
          json({
            ...health,
            mode: "live",
            planner: "deterministic",
            place_source: "osm",
            gazetteer: { state: "loaded", cities: 34298 },
          }),
        );
      });
      await page.goto("/");
    },
  ],
  [
    "explore-loading",
    async (page) => {
      await page.route("**/api/places?**", hang);
      await page.goto("/");
    },
  ],
  [
    "explore-error",
    async (page) => {
      await page.route("**/api/places?**", (route) => route.fulfill({ status: 503, body: "{}" }));
      await page.goto("/");
    },
  ],
  [
    "plan-loading",
    async (page) => {
      await page.route("**/api/plans", hang);
      await page.goto("/?niche=plumber&where=Montreal");
      await page.waitForTimeout(1600);
    },
  ],
  ["plan", async (page) => page.goto("/?niche=plumber&where=Montreal")],
  ["plan-error", async (page) => page.goto("/?niche=astronaut&where=Mars")],
  ["run", async (page) => runPage(page)],
  ["run-sorted", async (page) => runPage(page, "&f=all,rated&sort=reviews")],
  [
    "run-selected",
    async (page) => {
      await runPage(page);
      await page.keyboard.press("j");
      await page.keyboard.press("x");
      await page.keyboard.press("j");
      await page.keyboard.press("x");
    },
  ],
  [
    "place-card",
    async (page) => {
      await runPage(page);
      await firstRow(page).getByRole("heading").getByRole("button").click();
      await page.getByRole("tab", { name: "Overview" }).waitFor();
    },
  ],
  [
    "place-card-activity",
    async (page) => {
      await runPage(page);
      await firstRow(page).getByRole("heading").getByRole("button").click();
      await page.getByRole("tab", { name: "Activity" }).click();
    },
  ],
  [
    "place-card-pitch-empty",
    async (page) => {
      await page.route("**/api/places/*/pitch?**", (route) =>
        route.fulfill({ status: 404, contentType: "application/json", body: '{"detail":"No pitch yet"}' }),
      );
      await openPitch(page);
      await page.getByRole("button", { name: "Draft pitch" }).waitFor();
    },
  ],
  ["place-card-pitch", async (page) => drafted(page, "Email")],
  ["place-card-pitch-call", async (page) => drafted(page, "Call")],
  [
    "run-empty",
    async (page) => {
      await page.route("**/api/runs/*/leads**", (route) => route.fulfill(json([])));
      await runPage(page).catch(() => {});
    },
  ],
  [
    "runs",
    async (page) => {
      await page.goto("/");
      await page.getByRole("button", { name: "Runs" }).click();
      await page.getByRole("dialog", { name: "Runs" }).waitFor();
    },
  ],
  ["settings", async (page) => page.goto("/settings")],
  ["pipeline", async (page) => page.goto("/pipeline")],
  ["lists", async (page) => page.goto("/lists")],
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
        // On a phone the map credit folds into its button after four seconds; shoot it folded.
        await page.waitForTimeout(width === "390" ? 4200 : 1200);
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
