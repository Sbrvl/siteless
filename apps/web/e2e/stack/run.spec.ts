import { readFile } from "node:fs/promises";
import { expect, test, type Page, type Route } from "@playwright/test";

// Runs against the real stack in demo mode (DEMO_MODE=true): Postgres, the API, the worker and this web app.
// Each test runs a whole demo search, so they get more than the default 30 s.
test.describe.configure({ timeout: 90_000 });

const searchBox = (page: Page) => page.getByRole("searchbox", { name: "Search a trade in a place" });
const results = (page: Page) => page.getByRole("list", { name: "Results" }).getByRole("listitem");

/** Plans plumbers in Montreal, starts the run and waits for it to finish. */
async function finishedRun(page: Page) {
  await page.goto("/?niche=plumber&where=Montreal");
  await page.getByRole("button", { name: /^Start run · free/ }).click();
  await expect(page).toHaveURL(/\/\?run=[0-9a-f-]{36}$/);
  // The run header is in once the run has loaded; its progress bar goes when the run ends.
  await expect(page.getByRole("heading", { level: 1, name: "Plumber in Montreal" })).toBeVisible();
  await expect(page.getByRole("progressbar", { name: "Search progress" })).toBeHidden({ timeout: 30_000 });
  await expect(results(page).first()).toBeVisible();
}

/**
 * Holds the browser's reads of a run (the run and its live events) until released. A demo run can end
 * within a second, before a slow page first fetches it; holding the answers keeps the run as Start run
 * returned it (queued), so a test can see the running state, then let the real answers through.
 */
async function holdRunReads(page: Page) {
  const held: Route[] = [];
  let open = false;
  const pattern = /\/api\/runs\/[0-9a-f-]{36}(\/events)?(\?.*)?$/;
  await page.route(pattern, (route) =>
    open || route.request().method() !== "GET" ? route.continue() : void held.push(route),
  );
  return async () => {
    open = true;
    await Promise.all(held.map((route) => route.continue()));
  };
}

/** Opens the first result's card and returns the place's name. */
async function openFirst(page: Page) {
  await results(page).first().getByRole("heading").getByRole("button").click();
  await expect(page).toHaveURL(/&place=\d+$/);
  // The run's last refetch can reorder the rows, so the name comes from the card, whose name takes focus.
  const heading = page.getByRole("heading", { level: 2 }).and(page.locator(":focus"));
  await expect(heading).toBeVisible();
  const name = (await heading.textContent()) ?? "";
  const card = page.getByRole("region", { name, exact: true });
  await expect(card.getByRole("heading", { level: 2, name, exact: true })).toBeFocused();
  return { name, card };
}

test("search, plan, run, add a place to the CRM, work it on its lead page, and export", async ({ page }) => {
  await page.goto("/");
  await searchBox(page).fill("plumber in Montreal");
  await searchBox(page).press("Enter");
  await expect(page).toHaveURL(/\/\?niche=plumber&where=Montreal$/);
  const plan = page.getByRole("complementary", { name: "Plan" });
  await expect(plan.getByRole("heading", { level: 1, name: "Plumber in Montreal" })).toBeVisible();
  await expect(plan.getByText("56 searches", { exact: true })).toBeVisible();
  await expect(plan.getByText("free: sample data")).toBeVisible();
  await expect(plan.getByRole("list", { name: "Terms and cities left out of the plan" })).toContainText(
    "Home Depot",
  );

  const release = await holdRunReads(page);
  await page.getByRole("button", { name: /^Start run · free/ }).click();
  await expect(page).toHaveURL(/\/\?run=[0-9a-f-]{36}$/);
  await expect(page.getByRole("region", { name: "Search in progress" })).toBeVisible();
  await release();
  await expect(page.getByRole("region", { name: "Search in progress" })).toBeHidden({ timeout: 30_000 });
  // The last places arrive with the run's final refetch, just after the progress card goes.
  await expect.poll(() => results(page).count()).toBeGreaterThan(5);

  const { name, card } = await openFirst(page);
  await expect(card.getByRole("heading", { name: "Why it's a lead" })).toBeVisible();
  await expect(card.getByRole("link", { name: "Call" })).toHaveAttribute("href", /^tel:\+/);

  // Places are shared across runs, so an earlier test may have added this one already.
  const id = Number(new URL(page.url()).searchParams.get("place"));
  expect((await page.request.patch(`/api/places/${id}`, { data: { in_crm: false } })).ok()).toBeTruthy();
  await page.reload();
  // Found by its role on the page: a reload can bring the place's newer name than the run's row had.
  const opened = page.locator("[data-card]");
  await opened.getByRole("button", { name: "Add to CRM" }).click();
  await expect(page.getByText(/added to the CRM$/)).toBeVisible();
  await opened.getByRole("link", { name: "In CRM" }).click();
  await expect(page).toHaveURL(new RegExp(`/crm/leads/${id}$`));
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  const stage = page.getByRole("radiogroup", { name: "Stage" });
  await stage.getByRole("radio", { name: "Lost" }).click();
  await expect(stage.getByRole("radio", { name: "Lost" })).toHaveAttribute("aria-checked", "true");
  await stage.getByRole("radio", { name: "Contacted" }).click();
  await expect(page.getByText(/marked Contacted$/)).toBeVisible();
  await expect(stage.getByRole("radio", { name: "Contacted" })).toHaveAttribute("aria-checked", "true");
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(stage.getByRole("radio", { name: "Lost" })).toHaveAttribute("aria-checked", "true");
  await stage.getByRole("radio", { name: "Contacted" }).click();

  const note = `Called the owner, wants a quote ${Date.now()}`;
  await page.getByRole("textbox", { name: "Note", exact: true }).fill(note);
  await expect(page.getByText("Saved", { exact: true })).toBeVisible();

  await page.getByRole("button", { name: "Lists" }).click();
  const picker = page.getByRole("dialog", { name: "Add to a list" });
  const list = `Montreal calls ${Date.now()}`;
  await picker.getByRole("textbox", { name: "New list" }).fill(list);
  await picker.getByRole("button", { name: "Create" }).click();
  await expect(page.getByText(`Added 1 place to ${list}`)).toBeVisible();
  await expect(picker).toBeHidden();

  // The note, stage and activity survive a reload of the lead's page.
  await page.reload();
  await expect(page.getByRole("textbox", { name: "Note", exact: true })).toHaveValue(note);
  await expect(page.getByRole("radio", { name: "Contacted" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("list", { name: "Activity" })).toContainText(list);
  await expect(page.getByRole("link", { name: "Open on map" }).first()).toHaveAttribute(
    "href",
    `/?place=${id}`,
  );

  await page.goBack();
  await expect(page).toHaveURL(/\/\?run=[0-9a-f-]{36}&place=\d+$/);
  await page.getByRole("button", { name: "Back to the list" }).click();
  await expect(opened).toBeHidden();
  await results(page).first().getByRole("checkbox").check();
  await results(page).nth(1).getByRole("checkbox").check();
  const bulk = page.getByRole("toolbar", { name: "Selected places" });
  await expect(bulk).toContainText("2 selected");
  await bulk.getByRole("button", { name: "Export" }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("menuitem", { name: "CSV" }).click(),
  ]);
  const csv = await readFile((await download.path()) ?? "", "utf-8");
  expect(csv.charCodeAt(0)).toBe(0xfeff);
  expect(csv).toContain(name);
  expect(csv.trim().split("\n")).toHaveLength(3);
});

test("the explorer lists every place found so far, without the CRM's stages", async ({ page }) => {
  await finishedRun(page);
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Your places" })).toBeVisible();
  await expect(page.getByText(/\d+ without a website/)).toBeVisible();
  const places = page.getByRole("list", { name: "Your places" }).getByRole("listitem");
  await expect(places.first()).toBeVisible();
  await expect(page.getByRole("group", { name: "Stage" })).toBeHidden();
});

test("keyboard only: step, open, set a stage, undo, close and select", async ({ page }) => {
  await finishedRun(page);
  await page.keyboard.press("j");
  // Focus follows the cursor, so a screen reader hears which place the keys act on.
  await expect(results(page).first().getByRole("heading").getByRole("button")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/&place=\d+$/);
  const name = (await page.getByRole("heading", { level: 2 }).first().textContent()) ?? "";
  await page.keyboard.press("5");
  await expect(page.getByText(`${name} marked Lost`)).toBeVisible();
  await page.keyboard.press("ControlOrMeta+z");
  await expect(page.getByText(`${name} marked Lost`)).toBeHidden();
  await page.keyboard.press("j");
  await expect(page.getByRole("heading", { level: 2 }).first()).not.toHaveText(name);
  const second = (await page.getByRole("heading", { level: 2 }).first().textContent()) ?? "";
  await page.keyboard.press("Escape");
  await expect(page).not.toHaveURL(/place=/);
  await expect(results(page).getByRole("button", { name: second, exact: true })).toBeFocused();
  await page.keyboard.press("x");
  await expect(page.getByRole("toolbar", { name: "Selected places" })).toContainText("1 selected");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("toolbar", { name: "Selected places" })).toBeHidden();
});

test("on a phone the results are a sheet and a place opens in it", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await finishedRun(page);
  const sheet = page.getByRole("region", { name: "Results" });
  await expect(sheet).toHaveAttribute("data-snap", "half");
  const { card } = await openFirst(page);
  await expect(card.getByRole("link", { name: "Call" })).toBeVisible();
  await expect(searchBox(page)).toBeVisible();
});

test("on a phone a row's presence label stays on one line beside the phone number", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await finishedRun(page);
  const labels = page.getByRole("list", { name: "Results" }).locator("[data-presence]");
  await expect(labels.first()).toBeVisible();
  for (const label of await labels.all()) {
    expect((await label.boundingBox())!.height).toBeLessThan(24);
  }
});

test("on a phone, stepping through the sheet with the keys never scrolls the map off the screen", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await finishedRun(page);
  for (const key of ["j", "x", "j", "x", "j"]) await page.keyboard.press(key);
  await expect(page.getByRole("toolbar", { name: "Selected places" })).toContainText("2 selected");
  expect(await page.locator("main").evaluate((main) => main.scrollTop)).toBe(0);
  const bar = await page.getByRole("toolbar", { name: "Selected places" }).boundingBox();
  expect(bar!.y + bar!.height).toBeGreaterThan(844 - 40);
});

test("the API refuses calls without the token, and the web origin adds it without leaking it", async ({
  page,
  request,
}) => {
  const token = process.env.API_TOKEN;
  test.skip(!token, "API_TOKEN is not set for this stack");
  expect((await request.get(`${process.env.API_URL}/runs`)).status()).toBe(401);
  const response = await page.request.get("/api/runs");
  expect(response.status()).toBe(200);
  for (const [name, value] of Object.entries(response.headers())) {
    expect(value, `response header ${name}`).not.toContain(token);
  }
});

test("the plan shows the API's reason when it cannot plan", async ({ page }) => {
  await page.goto("/?niche=astronaut&where=Mars");
  const alert = page.getByRole("alert").filter({ hasText: "Could not plan" });
  await expect(alert).toContainText("Demo mode has no recorded plan");
  await alert.getByRole("link", { name: "Klempner in Berlin" }).click();
  await expect(page).toHaveURL(/\/\?niche=Klempner&where=Berlin$/);
  await expect(page.getByRole("heading", { level: 1, name: "Klempner in Berlin" })).toBeVisible();
});

test("a run that does not exist explains itself", async ({ page }) => {
  await page.goto("/?run=00000000-0000-0000-0000-000000000000");
  const alert = page.getByRole("alert").filter({ hasText: "does not exist" });
  await expect(alert.getByRole("heading", { name: "This run does not exist" })).toBeVisible();
  await expect(alert.getByRole("link", { name: "Back to your places" })).toHaveAttribute("href", "/");
});

test("Find and the CRM are two workspaces: the switch, the CRM's pages and g m back", async ({ page }) => {
  await page.goto("/");
  const workspace = page.getByRole("navigation", { name: "Workspace" });
  await expect(workspace.getByRole("link", { name: "Find" })).toHaveAttribute("aria-current", "page");
  await workspace.getByRole("link", { name: "CRM" }).click();
  await expect(page).toHaveURL(/\/crm\/leads$/);
  await expect(page.getByRole("heading", { level: 1, name: "Leads" })).toBeVisible();
  // The CRM has no map.
  await expect(page.locator(".maplibregl-map")).toHaveCount(0);
  const crm = page.getByRole("navigation", { name: "CRM" });
  await crm.getByRole("link", { name: "Pipeline" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Pipeline" })).toBeVisible();
  await crm.getByRole("link", { name: "Lists" }).click();
  await expect(page).toHaveURL(/\/crm\/lists$/);
  await page.keyboard.press("g");
  await page.keyboard.press("f");
  await expect(page.getByRole("heading", { level: 1, name: "Follow-ups" })).toBeVisible();
  await page.keyboard.press("g");
  await page.keyboard.press("m");
  await expect(page).toHaveURL(/\/$/);
});

test("the layers menu changes the basemap, and the choice survives a reload", async ({ page }) => {
  await page.goto("/?niche=plumber&where=Montreal");
  const layers = page.getByRole("button", { name: "Layers" });
  await layers.click();
  await page.getByRole("radio", { name: "Dark" }).click();
  await page.keyboard.press("Escape");
  await expect(layers).toBeFocused();

  await page.reload();
  await page.getByRole("button", { name: "Layers" }).click();
  await expect(page.getByRole("radio", { name: "Dark" })).toHaveAttribute("aria-checked", "true");
  await expect(page.locator("canvas.maplibregl-canvas")).toBeVisible();
});
