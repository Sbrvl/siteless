import { expect, test } from "@playwright/test";

test("a typed phrase becomes a plan URL", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("search", { name: "Plan a search" })).toBeVisible();
  // The shortcut listener attaches on hydration, so retry until the page answers it.
  await expect(async () => {
    await page.keyboard.press("/");
    await expect(page.getByRole("textbox", { name: "Trade" })).toBeFocused({ timeout: 500 });
  }).toPass();
  await page.keyboard.type("plumbers in Laval");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/plan\?niche=plumbers&where=Laval$/);
});

test("text typed before the runs load survives their arrival", async ({ page }) => {
  // Hold the runs until the user is mid-search, then answer with none: the first-visit state.
  let answerRuns!: () => void;
  const runsAnswered = new Promise<void>((resolve) => (answerRuns = resolve));
  await page.route("**/api/runs?*", async (route) => {
    await runsAnswered;
    await route.fulfill({ json: [] });
  });
  await page.goto("/");
  const trade = page.getByRole("textbox", { name: "Trade" });
  await expect(async () => {
    await page.keyboard.press("/");
    await expect(trade).toBeFocused({ timeout: 500 });
  }).toPass();
  await page.keyboard.type("plumbers");
  const runsLoaded = page.waitForResponse("**/api/runs?*");
  answerRuns();
  await runsLoaded;
  await expect(page.getByText("Plan: terms in the local language")).toBeVisible();
  await expect(page.getByRole("complementary", { name: "Getting started" })).toBeVisible();
  await page.keyboard.type(" in Laval");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/plan\?niche=plumbers&where=Laval$/);
});

test("the command palette opens from the keyboard", async ({ page }) => {
  await page.goto("/");
  // The shortcut listener attaches on hydration, so retry until the page answers it.
  await expect(async () => {
    await page.keyboard.press("ControlOrMeta+k");
    await expect(page.getByRole("dialog", { name: "Command palette" })).toBeVisible({ timeout: 500 });
  }).toPass();
  await page.keyboard.type("settings");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/settings$/);
});

test("closing the palette with Esc returns focus to the button that opened it", async ({ page }) => {
  await page.goto("/");
  const commands = page.getByRole("button", { name: /^Commands/ });
  await commands.click();
  await expect(page.getByRole("dialog", { name: "Command palette" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(commands).toBeFocused();
});

test("an empty search names the missing field under the box and focuses it", async ({ page }) => {
  await page.goto("/");
  const trade = page.getByRole("textbox", { name: "Trade" });
  const place = page.getByRole("textbox", { name: "Place" });
  // The submit handler attaches on hydration, so retry until the page answers it.
  await expect(async () => {
    await page.getByRole("button", { name: "Plan", exact: true }).click();
    await expect(page.getByText("Add a trade, like plumbers.")).toBeVisible({ timeout: 500 });
  }).toPass();
  await expect(trade).toBeFocused();
  await expect(trade).toHaveAttribute("aria-invalid", "true");
  await expect(trade).toHaveAccessibleDescription("Add a trade, like plumbers.");

  await trade.fill("plumbers");
  await page.getByRole("button", { name: "Plan", exact: true }).click();
  await expect(page.getByText("Add a place, like Lisbon or 75011.")).toBeVisible();
  await expect(place).toBeFocused();
  await expect(place).toHaveAccessibleDescription("Add a place, like Lisbon or 75011.");
  await expect(page).toHaveURL(/\/$/);
});

test.describe("before the page has hydrated", () => {
  test.use({ javaScriptEnabled: false });

  test("a search typed into one field still opens its plan", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("textbox", { name: "Trade" }).fill("plumbers in Laval");
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/plan\?niche=plumbers&where=Laval$/);
  });

  test("a search sent from a filtered plan keeps its filters", async ({ page }) => {
    await page.goto("/plan?niche=plumbers&where=Laval&presence=none&minReviews=10");
    await page.getByRole("textbox", { name: "Trade" }).fill("roofers in Lisbon");
    await page.getByRole("textbox", { name: "Place" }).fill("");
    await page.getByRole("textbox", { name: "Trade" }).press("Enter");
    await expect(page).toHaveURL(/\/plan\?niche=roofers&where=Lisbon&presence=none&minReviews=10$/);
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
