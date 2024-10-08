import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

// Runs against the real stack in demo mode: Postgres, the API, the worker and this web app.

test("search, review the plan, follow the run live, triage a lead and export", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Trade" }).fill("plumber in Montreal");
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(/\/plan\?niche=plumber&where=Montreal/);
  const plan = page.getByRole("complementary", { name: "Plan" });
  await expect(plan.getByRole("heading", { level: 1, name: "plumber in Montreal" })).toBeVisible();
  await expect(plan.getByText("56 queries", { exact: true })).toBeVisible();
  await expect(plan.getByText("free: sample data")).toBeVisible();
  await expect(plan.getByRole("list", { name: "Terms and cities left out of the plan" })).toContainText(
    "Home Depot",
  );

  await page.getByRole("button", { name: "Start run · free" }).click();
  await expect(page).toHaveURL(/\/runs\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("progressbar", { name: "Run progress" })).toHaveAttribute(
    "aria-valuenow",
    "100",
    { timeout: 30_000 },
  );
  await expect(page.getByRole("definition").filter({ hasText: "/56" })).toHaveText("56/56");

  const rows = page.getByRole("list", { name: "Leads" }).getByRole("button");
  await expect(rows.first()).toBeVisible();
  expect(await rows.count()).toBeGreaterThan(5);

  const name = (await rows.first().locator(".n").textContent()) ?? "";
  await rows.first().click();
  const card = page.getByRole("region", { name });
  await expect(card.getByRole("heading", { level: 2, name })).toBeFocused();
  await expect(card.getByRole("heading", { name: /^Why \d+$/ })).toBeVisible();
  await expect(card.getByRole("link", { name: "Call" })).toHaveAttribute("href", /^tel:\+/);
  // Places are shared across runs, so an earlier run may have triaged this one already.
  await card.getByRole("radio", { name: "Skipped" }).click();
  await expect(card.getByRole("radio", { name: "Skipped" })).toHaveAttribute("aria-checked", "true");
  await card.getByRole("radio", { name: "Contacted" }).click();
  await expect(page.getByText(`${name} marked Contacted`)).toBeVisible();
  await expect(card.getByRole("radio", { name: "Contacted" })).toHaveAttribute("aria-checked", "true");

  await page.keyboard.press("Escape");
  await expect(card).toBeHidden();
  await expect(rows.first()).toBeFocused();

  await page.getByRole("button", { name: "Export" }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("menuitem", { name: /^CSV/ }).click(),
  ]);
  const csv = await readFile((await download.path()) ?? "", "utf-8");
  expect(csv.charCodeAt(0)).toBe(0xfeff);
  expect(csv).toContain(name);
  expect(csv).toContain("contacted");

  await page.getByRole("link", { name: "Runs", exact: true }).click();
  await expect(page.getByRole("link", { name: "plumber" }).first()).toBeVisible();
});

test("the table view selects leads and marks them in one go", async ({ page }) => {
  await page.goto("/plan?niche=plumber&where=Montreal");
  await page.getByRole("button", { name: "Start run · free" }).click();
  await expect(page).toHaveURL(/\/runs\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("progressbar", { name: "Run progress" })).toHaveAttribute(
    "aria-valuenow",
    "100",
    {
      timeout: 30_000,
    },
  );
  await page.getByRole("radio", { name: "Table" }).click();
  await expect(page).toHaveURL(/view=table/);

  const boxes = page.locator("tbody").getByRole("checkbox");
  await boxes.nth(0).click();
  await boxes.nth(2).click({ modifiers: ["Shift"] });
  const bulk = page.getByRole("toolbar", { name: "Bulk actions" });
  await expect(bulk).toContainText("3 selected");
  await bulk.getByRole("button", { name: "Skipped" }).click();
  await expect(page.getByText("3 leads marked Skipped")).toBeVisible();
  await expect(bulk).toBeHidden();

  await page.reload();
  await page
    .getByRole("complementary", { name: "Filters" })
    .getByRole("checkbox", { name: /^Skipped/ })
    .check();
  await expect(page.locator("tbody").getByRole("checkbox")).toHaveCount(3);
});

test("filters chosen with the search open the run's leads already applied", async ({ page }) => {
  await page.goto("/plan?niche=plumber&where=Montreal&presence=none&minReviews=10");
  await expect(page.getByText("Leads filtered to No site · Any rating · 10+ reviews")).toBeVisible();
  await page.getByRole("button", { name: "Start run · free" }).click();
  await expect(page).toHaveURL(/\/runs\/[0-9a-f-]{36}\?presence=none&minReviews=10$/);
  await expect(page.getByRole("button", { name: /^No website/ })).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByText("Reviews≥ 10")).toBeVisible();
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

test("the plan step shows the API's reason when it cannot plan", async ({ page }) => {
  await page.goto("/plan?niche=astronaut&where=Mars");
  const alert = page.getByRole("alert").filter({ hasText: "Could not plan" });
  await expect(alert).toContainText("Could not plan this search");
  await expect(alert).toContainText("Demo mode has no recorded plan");
  await alert.getByRole("link", { name: "Klempner in Berlin" }).click();
  await expect(page).toHaveURL(/\/plan\?niche=Klempner&where=Berlin$/);
  await expect(page.getByRole("heading", { level: 1, name: "Klempner in Berlin" })).toBeVisible();
});

test("a run that does not exist explains itself, whatever the id looks like", async ({ page }) => {
  for (const id of ["00000000-0000-0000-0000-000000000000", "not-a-uuid"]) {
    await page.goto(`/runs/${id}`);
    const alert = page.getByRole("alert").filter({ hasText: "does not exist" });
    await expect(alert.getByRole("heading", { name: "This run does not exist" })).toBeVisible();
    await expect(alert).not.toContainText("valid UUID");
    await expect(alert.getByRole("link", { name: "All runs" })).toHaveAttribute("href", "/runs");
  }
});

test("the map toggles are one solid group, the legend shows once, and on a phone they scroll", async ({
  page,
}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/plan?niche=plumber&where=Montreal");
  await page.getByRole("button", { name: "Start run · free" }).click();
  await expect(page.getByRole("progressbar", { name: "Run progress" })).toHaveAttribute(
    "aria-valuenow",
    "100",
    { timeout: 30_000 },
  );
  const group = page.getByRole("group", { name: "Show on the map" });
  const boxes = await group
    .getByRole("button")
    .evaluateAll((buttons) => buttons.map((b) => b.getBoundingClientRect().toJSON() as DOMRect));
  expect(boxes).toHaveLength(3);
  // No gap between chips for a basemap label to show through, and one row.
  for (let i = 1; i < boxes.length; i++) {
    expect(Math.abs(boxes[i].x - (boxes[i - 1].x + boxes[i - 1].width))).toBeLessThanOrEqual(1);
    expect(boxes[i].y).toBe(boxes[0].y);
  }
  expect(await group.evaluate((el) => getComputedStyle(el).backgroundColor)).not.toBe("rgba(0, 0, 0, 0)");
  await expect(page.locator(".lg-pin.none").filter({ visible: true })).toHaveCount(1);

  await page.setViewportSize({ width: 390, height: 844 });
  const phone = await group.evaluate((el) => ({
    inside: el.getBoundingClientRect().right <= 390 - 12,
    overflow: getComputedStyle(el).overflowX,
    rows: new Set([...el.children].map((c) => c.getBoundingClientRect().y)).size,
  }));
  expect(phone).toEqual({ inside: true, overflow: "auto", rows: 1 });
  await expect(page.locator(".lg-pin.none").filter({ visible: true })).toHaveCount(1);
});

test("the layers menu changes the basemap, and the choice survives a reload", async ({ page }) => {
  await page.goto("/plan?niche=plumber&where=Montreal");
  const layers = page.getByRole("button", { name: "Layers" });
  await layers.click();
  await page.getByRole("radio", { name: "Dark" }).click();
  await page.getByRole("checkbox", { name: "Lead density" }).check();
  await page.keyboard.press("Escape");
  await expect(layers).toBeFocused();

  await page.reload();
  await page.getByRole("button", { name: "Layers" }).click();
  await expect(page.getByRole("radio", { name: "Dark" })).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("checkbox", { name: "Lead density" })).toBeChecked();
  await expect(page.locator("canvas.maplibregl-canvas")).toBeVisible();
});
