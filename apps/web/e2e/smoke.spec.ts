import { expect, test } from "@playwright/test";

test("a typed phrase becomes a plan URL", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await page.keyboard.press("/");
  await expect(page.getByRole("textbox", { name: "Niche" })).toBeFocused();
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
  await page.keyboard.type("style");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/styleguide$/);
});

test("closing the palette with Esc returns focus to the button that opened it", async ({ page }) => {
  await page.goto("/");
  const commands = page.getByRole("button", { name: /^Commands/ });
  await commands.click();
  await expect(page.getByRole("dialog", { name: "Command palette" })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(commands).toBeFocused();
});
