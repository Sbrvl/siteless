import { readFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";

// Runs against the real stack in demo mode: Postgres, the API, the worker and this web app.

test("search, review the plan, follow the run live, triage a lead and export", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("textbox", { name: "Niche" }).fill("plumber in Montreal");
  await page.keyboard.press("Enter");

  await expect(page).toHaveURL(/\/plan\?niche=plumber&where=Montreal/);
  await expect(page.getByRole("heading", { level: 1, name: "Plumber in Montreal" })).toBeVisible();
  await expect(page.getByText("56 queries")).toBeVisible();
  await expect(page.getByText("Demo data · free")).toBeVisible();
  await expect(page.getByRole("list", { name: "Terms and cities left out of the plan" })).toContainText(
    "Home Depot",
  );

  await page.getByRole("button", { name: /Find leads/ }).click();
  await expect(page).toHaveURL(/\/runs\/[0-9a-f-]{36}$/);
  await expect(page.getByRole("progressbar", { name: "Run progress" })).toHaveAttribute(
    "aria-valuenow",
    "100",
    {
      timeout: 30_000,
    },
  );
  await expect(page.getByRole("list", { name: "Stages" })).toContainText("Searching 56/56");

  const rows = page.getByRole("list", { name: "Leads" }).getByRole("button");
  await expect(rows.first()).toBeVisible();
  expect(await rows.count()).toBeGreaterThan(5);

  const name = (await rows.first().locator("span.truncate").first().textContent()) ?? "";
  await rows.first().click();
  const panel = page.getByRole("complementary", { name });
  await expect(panel.getByRole("heading", { name: "Why this score" })).toBeVisible();
  await expect(panel.getByRole("link", { name: /555-/ })).toHaveAttribute("href", /^tel:\+/);
  await panel.getByRole("combobox", { name: "Status" }).selectOption("contacted");
  await expect(panel.getByText("Saved")).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("link", { name: "CSV" }).click(),
  ]);
  const csv = await readFile((await download.path()) ?? "", "utf-8");
  expect(csv.charCodeAt(0)).toBe(0xfeff);
  expect(csv).toContain(name);
  expect(csv).toContain("contacted");

  await page.keyboard.press("Escape");
  await expect(panel).toBeHidden();

  await page.getByRole("link", { name: "Runs", exact: true }).click();
  await expect(page.getByRole("link", { name: "Plumber in Montreal" }).first()).toBeVisible();
});

test("filters chosen with the search open the run's lead list already applied", async ({ page }) => {
  await page.goto("/plan?niche=plumber&where=Montreal&presence=none&minReviews=10");
  await expect(page.getByText("Leads filtered to No site · Any rating · 10+ reviews")).toBeVisible();
  await page.getByRole("button", { name: /Find leads/ }).click();
  await expect(page).toHaveURL(/\/runs\/[0-9a-f-]{36}\?presence=none&minReviews=10$/);
  await expect(page.getByRole("combobox", { name: "Presence" })).toHaveValue("none");
  await expect(page.getByRole("combobox", { name: "Reviews" })).toHaveValue("10");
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
});

test("a run that does not exist explains itself", async ({ page }) => {
  await page.goto("/runs/00000000-0000-0000-0000-000000000000");
  await expect(page.getByRole("alert").filter({ hasText: "Could not open" })).toContainText(
    "No run 00000000-0000-0000-0000-000000000000",
  );
});
