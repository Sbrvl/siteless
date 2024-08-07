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
