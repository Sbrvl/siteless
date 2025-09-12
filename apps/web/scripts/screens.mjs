// Screenshots of every screen at 1440 and 390 wide, light and dark, against a running stack.
// Usage: node scripts/screens.mjs <out-dir> [name-filter] ; BASE_URL defaults to http://localhost:3000.
// Run it on a fresh demo stack (DEMO_MODE=true, empty database) seeded with scripts/seed-demo.mjs,
// never on one the e2e suite or a person has used: the CRM shots show exactly the seeded leads.
// Shots show the stack as it is: against a demo stack they carry the Sample data tag, so the README
// never passes recorded data off as a live run.
import { mkdir } from "node:fs/promises";
import { chromium } from "@playwright/test";

const BASE = process.env.BASE_URL ?? "http://localhost:3000";
const [out = "screens", only = ""] = process.argv.slice(2);
const SIZES = { 1440: { width: 1440, height: 900 }, 390: { width: 390, height: 844 } };

/** The seeded lead the CRM shots show: contacted, called, pitched, a follow-up in two days. */
const LEAD = "Plomberie Dubois";

async function leadPage(page) {
  const leads = await (await page.request.get(`${BASE}/api/crm/leads`)).json();
  const lead = leads.find((entry) => entry.name === LEAD);
  if (!lead) throw new Error(`${LEAD} is not in the CRM; run scripts/seed-demo.mjs on a fresh demo stack`);
  await page.goto(`/crm/leads/${lead.id}`);
  await page.getByRole("heading", { level: 2, name: "Pitch" }).waitFor();
}

async function openPitch(page) {
  await leadPage(page);
  await page.getByRole("heading", { level: 2, name: "Pitch" }).scrollIntoViewIfNeeded();
}

/** The lead's pitch with the draft the seed made on the channel. */
async function drafted(page, channel) {
  await openPitch(page);
  await page.getByRole("radio", { name: channel }).click();
  await page.getByRole("article", { name: channel === "Email" ? "Email" : "Call script" }).waitFor();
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

// Area searches (PR G): the map is aria-busy until it has loaded and framed what it shows.
// A shape over Laval, where the demo's recorded plumbers are; it leaves a few of them outside.
const SHAPE = "45.645,-73.8;45.62,-73.68;45.55,-73.66;45.51,-73.76;45.56,-73.85";
const shapePlan = `/?niche=plumber&area=45.5775,-73.755,8.4&shape=${encodeURIComponent(SHAPE)}`;

async function mapReady(page, url = "/?niche=plumber&where=Montreal") {
  await page.goto(url);
  await page.locator(".maplibregl-map:not([aria-busy])").waitFor();
  await page.waitForTimeout(600);
}

/** A point on the part of the map the panel leaves free, as fractions of it. */
async function mapPoint(page, x, y) {
  const { width, height } = page.viewportSize();
  const left = width > 760 ? 408 : 0;
  return { x: left + (width - left) * x, y: height * y };
}

async function dragMap(page, from, to) {
  const start = await mapPoint(page, ...from);
  const end = await mapPoint(page, ...to);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 10 });
  await page.mouse.up();
}

async function drawShapeCorners(page, corners) {
  await page.getByRole("button", { name: "Draw an area" }).click();
  await page.getByRole("menuitem", { name: "Draw a shape" }).click();
  for (const [x, y] of corners) {
    const point = await mapPoint(page, x, y);
    await page.mouse.click(point.x, point.y);
  }
}

const AREA_SHOTS = [
  [
    "area-search-this-area",
    async (page) => {
      await mapReady(page);
      await dragMap(page, [0.5, 0.3], [0.45, 0.28]);
      await page.getByRole("button", { name: "Search this area" }).waitFor();
    },
  ],
  [
    "area-draw-menu",
    async (page) => {
      await mapReady(page);
      await page.getByRole("button", { name: "Draw an area" }).click();
      await page.getByRole("menuitem", { name: "Search the visible map" }).waitFor();
    },
  ],
  [
    "area-drawing-shape",
    async (page) => {
      await mapReady(page);
      const narrow = page.viewportSize().width <= 760;
      await drawShapeCorners(
        page,
        narrow
          ? [
              [0.25, 0.38],
              [0.75, 0.38],
              [0.7, 0.47],
            ]
          : [
              [0.3, 0.3],
              [0.65, 0.28],
              [0.7, 0.65],
            ],
      );
      const pointer = await mapPoint(page, narrow ? 0.3 : 0.35, narrow ? 0.48 : 0.68);
      await page.mouse.move(pointer.x, pointer.y);
    },
  ],
  ["area-shape-plan", async (page) => mapReady(page, shapePlan)],
  ["area-circle-plan", async (page) => mapReady(page, "/?niche=plumber&area=45.55,-73.62,12")],
];

/** name, then a function that takes the page to the state to capture. */
const SHOTS = [
  ...AREA_SHOTS,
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
      await page
        .locator("[data-card]")
        .getByText(/^(Add to CRM|In CRM)$/)
        .waitFor();
    },
  ],
  ["lead", async (page) => leadPage(page)],
  [
    "lead-pitch-empty",
    async (page) => {
      await page.route("**/api/places/*/pitch?**", (route) =>
        route.fulfill({ status: 404, contentType: "application/json", body: '{"detail":"No pitch yet"}' }),
      );
      await openPitch(page);
      await page.getByRole("button", { name: "Draft pitch" }).waitFor();
    },
  ],
  ["lead-pitch", async (page) => drafted(page, "Email")],
  ["lead-pitch-call", async (page) => drafted(page, "Call")],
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
  [
    "crm-leads",
    async (page) => {
      await page.goto("/crm/leads");
      await page.getByRole("table").waitFor();
    },
  ],
  ["pipeline", async (page) => page.goto("/crm/pipeline")],
  ["lists", async (page) => page.goto("/crm/lists")],
  ["follow-ups", async (page) => page.goto("/crm/follow-ups")],
  [
    "palette",
    async (page) => {
      await page.goto("/");
      await page.waitForLoadState("networkidle");
      await page.keyboard.press("ControlOrMeta+k");
      await page.getByRole("dialog", { name: "Command palette" }).waitFor();
    },
  ],
  // Last: it starts a run, which every later shot of Find and the palette would show.
  [
    "area-runs-drawer",
    async (page) => {
      await mapReady(page, shapePlan);
      await page.getByRole("button", { name: /^Start run/ }).click();
      await page.waitForURL(/run=.*shape=/);
      await page
        .getByRole("progressbar", { name: "Search progress" })
        .waitFor({ state: "hidden", timeout: 60_000 });
      await page.getByRole("button", { name: "Runs" }).click();
      await page.locator("[data-area-outline]").first().waitFor();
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
