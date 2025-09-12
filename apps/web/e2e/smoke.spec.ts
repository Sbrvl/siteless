import { expect, test, type Page } from "@playwright/test";

const searchBox = (page: Page) => page.getByRole("searchbox", { name: "Search a trade in a place" });

/** Key listeners attach on hydration, so retry until the page answers the key. */
async function focusSearch(page: Page) {
  await expect(async () => {
    await page.keyboard.press("/");
    await expect(searchBox(page)).toBeFocused({ timeout: 500 });
  }).toPass();
}

test("a typed phrase plans that trade in that place, on the map", async ({ page }) => {
  await page.goto("/");
  await focusSearch(page);
  await page.keyboard.type("plumbers in Laval");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/\?niche=plumbers&where=Laval$/);
  // The same search card stays on the plan screen, with the search in it.
  await expect(searchBox(page)).toHaveValue("plumbers in Laval");
});

test("an empty search says what to type, and a trade alone on the whole world asks to zoom in", async ({
  page,
}) => {
  await page.goto("/");
  await focusSearch(page);
  await page.keyboard.press("Enter");
  await expect(searchBox(page)).toHaveAccessibleDescription("Type a trade, like “plumbers in Lisbon”.");
  await expect(searchBox(page)).toBeFocused();
  await page.keyboard.type("roofers");
  await page.keyboard.press("Enter");
  await expect(searchBox(page)).toHaveAccessibleDescription(/Zoom in to a town/);
  await expect(page).toHaveURL(/\/$/);
});

test("the command palette opens from the keyboard and goes to settings", async ({ page }) => {
  await page.goto("/");
  await expect(async () => {
    await page.keyboard.press("ControlOrMeta+k");
    await expect(page.getByRole("dialog", { name: "Command palette" })).toBeVisible({ timeout: 500 });
  }).toPass();
  await page.keyboard.type("settings");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/settings$/);
  await page.getByRole("link", { name: "Map" }).click();
  await expect(page).toHaveURL(/\/$/);
});

test("settings turn single-key shortcuts off, and the choice survives a reload", async ({ page }) => {
  await page.goto("/settings");
  const keys = page.getByRole("switch", { name: "Single-key shortcuts" });
  await expect(keys).toHaveAttribute("aria-checked", "true");
  await expect(async () => {
    await keys.click();
    await expect(keys).toHaveAttribute("aria-checked", "false", { timeout: 500 });
  }).toPass();
  await page.reload();
  await expect(page.getByRole("switch", { name: "Single-key shortcuts" })).toHaveAttribute(
    "aria-checked",
    "false",
  ); // With the switch off, ? no longer opens the shortcut sheet; ⌘K still opens the palette.
  await page.locator("body").press("?");
  await expect(page.getByRole("dialog", { name: "Keyboard shortcuts" })).toBeHidden();
  await page.locator("body").press("ControlOrMeta+k");
  await expect(page.getByRole("dialog")).toBeVisible();
});

test("old pipeline and list links open in the CRM", async ({ page }) => {
  await page.goto("/pipeline?view=follow-ups");
  await expect(page).toHaveURL(/\/crm\/follow-ups/);
  await page.goto("/pipeline?q=dubois");
  await expect(page).toHaveURL(/\/crm\/pipeline\?q=dubois$/);
  await page.goto("/lists");
  await expect(page).toHaveURL(/\/crm\/lists$/);
  await page.goto("/?view=pipeline");
  await expect(page).toHaveURL(/\/crm\/pipeline/);
  await page.goto("/crm");
  await expect(page).toHaveURL(/\/crm\/leads$/);
});

test("old plan and run links open on the map", async ({ page }) => {
  await page.goto("/plan?niche=plumbers&where=Laval");
  await expect(page).toHaveURL(/\/\?niche=plumbers&where=Laval$/);
  await page.goto("/runs/0b0c2f2e-0000-4000-8000-000000000000");
  await expect(page).toHaveURL(/\/\?run=0b0c2f2e-0000-4000-8000-000000000000$/);
});

test.describe("before the page has hydrated", () => {
  test.use({ javaScriptEnabled: false });

  test("a search typed into the box still opens its plan", async ({ page }) => {
    await page.goto("/");
    await searchBox(page).fill("plumbers in Laval");
    await searchBox(page).press("Enter");
    await expect(page).toHaveURL(/\/\?niche=plumbers&where=Laval$/);
  });
});

test("the design gallery renders every section and its controls work from the keyboard", async ({ page }) => {
  await page.goto("/design");
  await expect(page.getByRole("heading", { name: "Design system", level: 1 })).toBeVisible();
  for (const name of [
    "Composition",
    "Tokens",
    "Actions",
    "Selection",
    "Place data",
    "Overlays",
    "States",
    "Sheet",
  ]) {
    await expect(page.getByRole("heading", { name, level: 2 })).toBeVisible();
  }
  const view = page.getByRole("radiogroup", { name: "View" });
  await view.getByRole("radio", { name: "Map" }).focus();
  await page.keyboard.press("ArrowRight");
  await expect(view.getByRole("radio", { name: "Pipeline" })).toBeChecked();
  await expect(view.getByRole("radio", { name: "Pipeline" })).toBeFocused();
  // The shared focus ring must draw: outline-none alone would leave keyboard focus invisible.
  const ring = await view
    .getByRole("radio", { name: "Pipeline" })
    .evaluate((radio) => getComputedStyle(radio).outlineStyle);
  expect(ring).toBe("solid");
});

test("the sheet handle answers a real drag, then Enter, then a tap", async ({ page }) => {
  await page.goto("/design#sheet");
  const sheet = page.getByRole("region", { name: "Results" });
  const handle = sheet.getByRole("button", { name: /^Results: .* Resize$/ });
  await expect(sheet).toHaveAttribute("data-snap", "half");
  await handle.scrollIntoViewIfNeeded();
  // Pointer handlers attach on hydration, so retry the drag until the page answers it.
  await expect(async () => {
    const box = await handle.boundingBox();
    if (!box) throw new Error("The sheet handle has no box");
    const x = box.x + box.width / 2;
    const y = box.y + box.height / 2;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x, y - 150, { steps: 10 });
    await page.mouse.up();
    await expect(sheet).toHaveAttribute("data-snap", "full", { timeout: 500 });
  }).toPass();
  // After a drag the handle still answers the keyboard (full cycles to peek)...
  await handle.focus();
  await page.keyboard.press("Enter");
  await expect(sheet).toHaveAttribute("data-snap", "peek");
  // ...and a real tap, whose click pointer capture must not swallow.
  await handle.click();
  await expect(sheet).toHaveAttribute("data-snap", "half");
});
