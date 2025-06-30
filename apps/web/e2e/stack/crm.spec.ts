import { expect, test, type APIRequestContext } from "@playwright/test";

// The CRM against the real stack in demo mode. Each test puts its own demo place in a known state.

type Place = { id: number; name: string; status: string; crm_added_at: string | null };

async function demoPlace(request: APIRequestContext, name: string): Promise<Place> {
  const found = await (await request.get(`/api/places?presence=any&q=${encodeURIComponent(name)}`)).json();
  if (!found.places.length) {
    const plan = await (
      await request.post("/api/plans", { data: { niche: "plumber", region: "Montreal" } })
    ).json();
    const run = await (await request.post("/api/runs", { data: { plan_id: plan.id } })).json();
    await expect
      .poll(async () => (await (await request.get(`/api/runs/${run.id}`)).json()).status, { timeout: 30_000 })
      .toBe("done");
    return demoPlace(request, name);
  }
  const place = found.places.find((entry: Place) => entry.name === name);
  expect(place, `demo place ${name}`).toBeTruthy();
  return place;
}

async function setPlace(request: APIRequestContext, id: number, data: object) {
  const response = await request.patch(`/api/places/${id}`, { data });
  expect(response.ok()).toBeTruthy();
}

test("Add to CRM on Find puts the place in the leads table", async ({ page, request }) => {
  const place = await demoPlace(request, "Robinet Royal");
  await setPlace(request, place.id, { in_crm: false });

  await page.goto(`/crm/leads?q=${encodeURIComponent(place.name)}`);
  await expect(page.getByText("No leads match").or(page.getByText("Nothing in the CRM yet"))).toBeVisible();

  await page.goto(`/?place=${place.id}`);
  const card = page.getByRole("region", { name: place.name, exact: true });
  await card.getByRole("button", { name: "Add to CRM" }).click();
  await expect(page.getByText(`${place.name} added to the CRM`)).toBeVisible();
  await expect(card.getByRole("link", { name: "In CRM" })).toHaveAttribute("href", `/crm/leads/${place.id}`);

  await page.goto(`/crm/leads?q=${encodeURIComponent(place.name)}`);
  await expect(page.getByRole("table").getByRole("link", { name: place.name })).toBeVisible();
});

test("the leads table sorts, filters and works from the keyboard", async ({ page, request }) => {
  const place = await demoPlace(request, "Plomberie Auteuil");
  await setPlace(request, place.id, { status: "new", follow_up_at: null });

  await page.goto("/crm/leads");
  const table = page.getByRole("table");
  const nameHeader = table.getByRole("columnheader", { name: "Name" });
  await nameHeader.getByRole("button").click();
  await expect(nameHeader).toHaveAttribute("aria-sort", "ascending");
  await nameHeader.getByRole("button").click();
  await expect(nameHeader).toHaveAttribute("aria-sort", "descending");
  await expect(page).toHaveURL(/sort=name&dir=desc/);

  await page.getByRole("button", { name: "Status: Any status" }).click();
  await page.getByRole("menuitemradio", { name: "New" }).click();
  await expect(page).toHaveURL(/status=new/);
  await page.getByRole("searchbox", { name: "Search the leads" }).fill(place.name);
  const link = table.getByRole("link", { name: place.name });
  await expect(link).toBeVisible();

  await link.focus();
  await page.keyboard.press("3");
  await expect(page.getByText(`${place.name} marked Meeting`)).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText(`${place.name} marked Meeting`)).toBeHidden();

  await link.focus();
  await page.keyboard.press("x");
  await expect(page.getByRole("region", { name: "Selected places" })).toContainText("1 selected");
  await page.keyboard.press("Escape");
  await expect(page.getByRole("region", { name: "Selected places" })).toBeHidden();

  await link.focus();
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`/crm/leads/${place.id}$`));
  await expect(page.getByRole("heading", { level: 1, name: place.name })).toBeVisible();
  await expect(page.getByRole("radiogroup", { name: "Stage" })).toBeVisible();
  await expect(page.getByRole("heading", { level: 2, name: "Pitch" })).toBeVisible();
});

test("a lead can be taken out of the CRM from its page", async ({ page, request }) => {
  const place = await demoPlace(request, "Plomberie Ste-Rose");
  await setPlace(request, place.id, { in_crm: true });
  await page.goto(`/crm/leads/${place.id}`);
  await page.getByRole("button", { name: "More actions" }).click();
  await page.getByRole("menuitem", { name: "Take out of the CRM" }).click();
  await expect(page.getByText(`${place.name} taken out of the CRM`)).toBeVisible();
  await expect(page).toHaveURL(/\/crm\/leads$/);
  await expect(page.getByRole("table").getByRole("link", { name: place.name })).toBeHidden();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("table").getByRole("link", { name: place.name })).toBeVisible();
});
