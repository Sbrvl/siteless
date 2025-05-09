import { expect, test, type Page } from "@playwright/test";

// Area searches against the real stack in demo mode: an area plans the recorded towns inside it.
test.describe.configure({ timeout: 90_000 });

const plan = (page: Page) => page.getByRole("complementary", { name: "Plan" });
const startRun = (page: Page) => page.getByRole("button", { name: /^Start run · free/ });
const canvas = (page: Page) => page.locator("canvas.maplibregl-canvas");

/** Plans plumbers in Montreal and waits until the map has framed the plan. */
async function montrealPlan(page: Page) {
  await page.goto("/?niche=plumber&where=Montreal");
  await expect(page.getByRole("heading", { level: 1, name: "Plumber in Montreal" })).toBeVisible();
  // The map is busy until it has loaded and framed the plan; a drag before that would race the fit.
  await expect(canvas(page)).toBeVisible();
  // MapLibre loads once its first tiles have come over the network, slower with many browsers at once.
  await expect(page.locator(".maplibregl-map:not([aria-busy])")).toHaveCount(1, { timeout: 20_000 });
}

/** A point on the map, as a fraction of the part the panel leaves free. */
async function at(page: Page, x: number, y: number) {
  const box = (await canvas(page).boundingBox())!;
  const left = (page.viewportSize()?.width ?? 0) > 760 ? 408 : 0;
  return { x: box.x + left + (box.width - left) * x, y: box.y + box.height * y };
}

async function drag(page: Page, from: [number, number], to: [number, number]) {
  const start = await at(page, ...from);
  const end = await at(page, ...to);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 10 });
  await page.mouse.up();
}

test("pan the map, Search this area, see the plan and start it", async ({ page }) => {
  await montrealPlan(page);
  const pill = page.getByRole("button", { name: "Search this area" });
  await expect(pill).toBeHidden();
  await drag(page, [0.5, 0.5], [0.45, 0.48]);
  await pill.click();
  await expect(page).toHaveURL(/\/\?niche=plumber&area=[-\d.]+%2C[-\d.]+%2C[\d.]+$/);
  await expect(plan(page).getByRole("heading", { level: 1, name: "Plumber in this area" })).toBeVisible();
  // It only planned: nothing runs until Start run.
  await expect(page.getByRole("region", { name: "Search in progress" })).toBeHidden();
  await expect(pill).toBeHidden();
  await startRun(page).click();
  await expect(page).toHaveURL(/\/\?run=[0-9a-f-]{36}$/);
  await expect(page.getByRole("list", { name: "Results" }).getByRole("listitem").first()).toBeVisible({
    timeout: 30_000,
  });
  // Back returns to the area's plan.
  await page.goBack();
  await expect(page).toHaveURL(/area=/);
  await expect(plan(page).getByRole("heading", { level: 1, name: "Plumber in this area" })).toBeVisible();
});

test("draw a circle, then change its radius", async ({ page }) => {
  await montrealPlan(page);
  await page.getByRole("button", { name: "Draw an area" }).click();
  await page.getByRole("menuitem", { name: "Draw a circle" }).click();
  await expect(page.getByRole("group", { name: "Drawing an area" })).toContainText("drag outwards");
  await drag(page, [0.5, 0.5], [0.6, 0.5]);
  await expect(page).toHaveURL(/\/\?niche=plumber&area=/);
  const radius = plan(page).getByRole("radiogroup", { name: "Radius in km" });
  await expect(radius.getByRole("radio", { checked: true })).toBeVisible();
  await radius.getByRole("radio", { name: "5", exact: true }).click();
  await expect(page).toHaveURL(/%2C5\.0$/);
});

test("draw a shape: its plan and run keep the shape, and the runs drawer outlines it", async ({ page }) => {
  await montrealPlan(page);
  await page.getByRole("button", { name: "Draw an area" }).click();
  await page.getByRole("menuitem", { name: "Draw a shape" }).click();
  const hint = page.getByRole("group", { name: "Drawing an area" });
  for (const [x, y] of [
    [0.3, 0.25],
    [0.75, 0.25],
    [0.75, 0.8],
    [0.3, 0.8],
  ] as const) {
    const point = await at(page, x, y);
    await page.mouse.click(point.x, point.y);
  }
  await hint.getByRole("button", { name: "Undo" }).click();
  const last = await at(page, 0.35, 0.75);
  await page.mouse.click(last.x, last.y);
  await hint.getByRole("button", { name: "Finish" }).click();
  await expect(page).toHaveURL(/&shape=[-\d.%A-F]+$/);
  await expect(plan(page).getByRole("region", { name: "Search area" })).toContainText(
    "Drawn shape · 4 corners",
  );

  await startRun(page).click();
  await expect(page).toHaveURL(/\/\?run=[0-9a-f-]{36}&shape=/);
  await expect(page.getByRole("progressbar", { name: "Search progress" })).toBeHidden({ timeout: 30_000 });

  await page.getByRole("button", { name: "Runs" }).click();
  const drawer = page.getByRole("dialog", { name: "Runs" });
  // Other tests start runs too; this browser's drawn runs are the ones with a shape's outline.
  const first = drawer
    .getByRole("listitem")
    .filter({ has: page.locator("[data-area-outline] path") })
    .first();
  await expect(first).toContainText(/^Plumber near /);
  await expect(first.locator("[data-area-outline] path")).toBeVisible();
  await first.getByRole("button", { name: "Run again" }).click();
  await expect(page).toHaveURL(/\/\?run=[0-9a-f-]{36}&shape=/);
});

test("keyboard only: the visible map as the area, a radius, and Start run", async ({ page }) => {
  await montrealPlan(page);
  const box = page.getByRole("searchbox", { name: "Search a trade in a place" });
  await box.focus();
  await box.fill("plumber");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Draw an area" })).toBeFocused();
  await page.keyboard.press("Enter");
  // The menu moves focus a moment after each key, so each step is checked before the next.
  await expect(page.getByRole("menuitem", { name: "Draw a circle" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: "Draw a shape" })).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(page.getByRole("menuitem", { name: "Search the visible map" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/\?niche=plumber&area=/);
  const radius = plan(page).getByRole("radiogroup", { name: "Radius in km" });
  await radius.getByRole("radio", { checked: true }).focus();
  await page.keyboard.press("ArrowLeft");
  await expect(page).toHaveURL(/niche=plumber&area=/);
  await expect(radius.getByRole("radio", { checked: true })).toBeFocused();
  await expect(startRun(page)).toBeEnabled();
  await page.keyboard.press("ControlOrMeta+Enter");
  await expect(page).toHaveURL(/\/\?run=[0-9a-f-]{36}$/);
});

test.describe("on a phone", () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test("tap a shape's corners, Finish, and see its plan", async ({ page }) => {
    await montrealPlan(page);
    await page.getByRole("button", { name: "Draw an area" }).click();
    await page.getByRole("menuitem", { name: "Draw a shape" }).click();
    // The hint sits under the map buttons, not over them.
    const hint = (await page.getByRole("group", { name: "Drawing an area" }).boundingBox())!;
    const locate = (await page.getByRole("button", { name: "Show my location" }).boundingBox())!;
    expect(hint.y).toBeGreaterThanOrEqual(locate.y + locate.height);
    // Between the drawing hint at the top and the sheet below.
    for (const [x, y] of [
      [0.3, 0.38],
      [0.7, 0.38],
      [0.5, 0.46],
    ] as const) {
      const point = await at(page, x, y);
      await page.touchscreen.tap(point.x, point.y);
    }
    await page
      .getByRole("group", { name: "Drawing an area" })
      .getByRole("button", { name: "Finish" })
      .click();
    await expect(page).toHaveURL(/&shape=/);
    await expect(page.getByRole("region", { name: "Search area" })).toContainText("Drawn shape · 3 corners");
  });
});
