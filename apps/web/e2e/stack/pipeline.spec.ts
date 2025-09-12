import { readFile } from "node:fs/promises";
import { expect, test, type APIRequestContext, type Page } from "@playwright/test";

// Runs against the real stack in demo mode. Each test works on its own demo place, found by name,
// and puts it in a known state first, so the tests do not depend on each other or on run.spec.ts.

type Place = { id: number; name: string; status: string; follow_up_at: string | null };

async function ensurePlaces(request: APIRequestContext) {
  const places = await (await request.get("/api/places?presence=any&limit=1")).json();
  if (places.counts.total > 0) return;
  const plan = await (
    await request.post("/api/plans", { data: { niche: "plumber", region: "Montreal" } })
  ).json();
  const run = await (await request.post("/api/runs", { data: { plan_id: plan.id } })).json();
  await expect
    .poll(async () => (await (await request.get(`/api/runs/${run.id}`)).json()).status, { timeout: 30_000 })
    .toBe("done");
}

/** The demo place with this name, reset to New with no follow-up; any change puts it in the CRM. */
async function freshPlace(request: APIRequestContext, name: string, change: object = {}): Promise<Place> {
  const found = await (await request.get(`/api/places?presence=any&q=${encodeURIComponent(name)}`)).json();
  const place = found.places.find((entry: Place) => entry.name === name);
  expect(place, `demo place ${name}`).toBeTruthy();
  const response = await request.patch(`/api/places/${place.id}`, {
    data: { status: "new", follow_up_at: null, ...change },
  });
  expect(response.ok()).toBeTruthy();
  return response.json();
}

const placeOf = async (request: APIRequestContext, id: number): Promise<Place> =>
  (await request.get(`/api/places/${id}`)).json();

const column = (page: Page, stage: string) => page.getByRole("region", { name: new RegExp(`^${stage}`) });

/** The browser's local date, which is what the page sends as today. */
const localDate = (page: Page, days = 0) =>
  page.evaluate((offset) => {
    const date = new Date();
    date.setDate(date.getDate() + offset);
    const pad = (value: number) => String(value).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }, days);

test.beforeAll(async ({ request }) => ensurePlaces(request));

test("move a card with the keyboard, undo it, then use the Move to menu", async ({ page, request }) => {
  const place = await freshPlace(request, "Plomberie Dubois");
  await page.goto(`/crm/pipeline?q=${encodeURIComponent(place.name)}`);
  const link = column(page, "New").getByRole("link", { name: place.name });
  await expect(link).toBeVisible();

  await link.focus();
  await page.keyboard.press("2");
  const moved = column(page, "Contacted").getByRole("link", { name: place.name });
  await expect(moved).toBeVisible();
  await expect(moved).toBeFocused();
  await expect(page.getByText(`${place.name} moved to Contacted`)).toBeVisible();
  await expect.poll(async () => (await placeOf(request, place.id)).status).toBe("contacted");

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(column(page, "New").getByRole("link", { name: place.name })).toBeVisible();
  await expect.poll(async () => (await placeOf(request, place.id)).status).toBe("new");

  await page.getByRole("button", { name: `Move ${place.name}` }).click();
  await page.getByRole("menuitem", { name: /Meeting/ }).click();
  await expect(column(page, "Meeting").getByRole("link", { name: place.name })).toBeVisible();
  await expect.poll(async () => (await placeOf(request, place.id)).status).toBe("meeting");
});

test("drag a card to another column", async ({ page, request }) => {
  const place = await freshPlace(request, "Les Tuyaux Gagnon");
  await page.goto(`/crm/pipeline?q=${encodeURIComponent(place.name)}`);
  const card = page.getByRole("article", { name: place.name });
  await expect(card).toBeVisible();
  const from = await card.boundingBox();
  const to = await column(page, "Won").boundingBox();
  if (!from || !to) throw new Error("the card and the Won column should be on screen");

  await page.mouse.move(from.x + from.width / 2, from.y + 12);
  await page.mouse.down();
  await page.mouse.move(from.x + from.width / 2 + 20, from.y + 20, { steps: 4 });
  await page.mouse.move(to.x + to.width / 2, to.y + 80, { steps: 12 });
  await page.mouse.up();

  await expect(column(page, "Won").getByRole("link", { name: place.name })).toBeVisible();
  await expect.poll(async () => (await placeOf(request, place.id)).status).toBe("won");
});

test("an overdue follow-up shows as due, and Done clears it", async ({ page, request }) => {
  await page.goto("/crm/pipeline");
  const yesterday = await localDate(page, -1);
  const place = await freshPlace(request, "Laval Drain Pros", {
    status: "contacted",
    follow_up_at: yesterday,
  });
  await page.reload();

  await expect(page.getByText(/follow-ups? due/)).toBeVisible();
  await page.getByRole("link", { name: "Review" }).click();
  await expect(page).toHaveURL(/\/crm\/follow-ups$/);
  const overdue = page.getByRole("region", { name: /^Overdue/ });
  await expect(overdue.getByRole("link", { name: place.name })).toBeVisible();

  await overdue
    .getByRole("listitem")
    .filter({ hasText: place.name })
    .getByRole("button", { name: "Done" })
    .click();
  await expect(page.getByText(`${place.name}: follow-up done`)).toBeVisible();
  await expect(overdue.getByRole("link", { name: place.name })).toBeHidden();
  await expect.poll(async () => (await placeOf(request, place.id)).follow_up_at).toBeNull();
});

test("create a list, add a place from the board, remove it with undo, export, delete", async ({
  page,
  request,
}) => {
  const place = await freshPlace(request, "Drain Vert Laval");
  const name = `Stack test ${Date.now()}`;

  await page.goto("/crm/lists");
  await page.getByRole("button", { name: "New list" }).first().click();
  await page.getByRole("textbox", { name: "Name" }).fill(name);
  await page.getByRole("button", { name: "Create list" }).click();
  await expect(page.getByRole("heading", { level: 1, name })).toBeVisible();
  await expect(page.getByText("Nothing on this list yet")).toBeVisible();
  const listUrl = page.url();

  await page.goto(`/crm/pipeline?q=${encodeURIComponent(place.name)}`);
  await page.getByRole("link", { name: place.name }).focus();
  await page.keyboard.press("x");
  const bar = page.getByRole("region", { name: "Selected places" });
  await expect(bar).toContainText("1 selected");
  await bar.getByRole("button", { name: "Add to list" }).click();
  await page.getByRole("dialog", { name: "Add to a list" }).getByRole("button", { name }).click();
  await expect(page.getByText(`Added 1 place to ${name}`)).toBeVisible();

  await page.goto(listUrl);
  const rows = page.getByRole("list", { name: `Places on ${name}` });
  await expect(rows.getByRole("link", { name: place.name })).toBeVisible();
  await rows.getByRole("button", { name: `Remove ${place.name} from the list` }).click();
  await expect(page.getByText(`Removed 1 place from ${name}`)).toBeVisible();
  await expect(page.getByText("Nothing on this list yet")).toBeVisible();
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByRole("link", { name: place.name })).toBeVisible();

  await page.getByRole("button", { name: "Export" }).click();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("menuitem", { name: "CSV", exact: true }).click(),
  ]);
  expect(await readFile((await download.path()) ?? "", "utf-8")).toContain(place.name);

  await page.getByRole("button", { name: `Actions for ${name}` }).click();
  await page.getByRole("menuitem", { name: "Delete list" }).click();
  await page
    .getByRole("dialog", { name: `Delete ${name}?` })
    .getByRole("button", { name: "Delete list" })
    .click();
  await expect(page).toHaveURL(/\/crm\/lists$/);
  await expect(page.getByRole("link", { name })).toBeHidden();
});
