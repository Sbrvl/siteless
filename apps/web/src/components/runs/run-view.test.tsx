import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, type Health, type Lead, type Run } from "@/lib/api/client";
import { keys } from "@/lib/api/queries";
import { INITIAL_PROGRESS } from "@/lib/api/run-events";
import { DEFAULT_FILTERS } from "@/lib/search";
import { dismissToast } from "@/lib/toast";
import { makeLead } from "@/test/lead";
import { RunView } from "./run-view";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace: vi.fn(), push: vi.fn() }),
  usePathname: () => "/runs/run",
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next/dynamic", () => ({ default: () => () => <div data-testid="map" /> }));
vi.mock("@/lib/api/run-events", async (original) => ({
  ...(await original<typeof import("@/lib/api/run-events")>()),
  useRunEvents: () => ({ ...INITIAL_PROGRESS, connection: "closed" }),
}));

const run = {
  id: "run",
  niche: "plumber",
  region: "Montreal",
  country: "CA",
  status: "done",
  estimate: { queries: 56, credits: 168, usd: 0.17 },
  cost: { queries: 56, credits: 0, usd: 0 },
  cancel_requested: false,
  error: null,
  created_at: "2026-12-19T12:00:00Z",
  started_at: "2026-12-19T12:00:00Z",
  finished_at: "2026-12-19T12:00:00.300Z",
  leads: 4,
  new_leads: 4,
} as unknown as Run;
const leads = ["Alpha", "Bravo", "Charlie", "Delta"].map((name, i) =>
  makeLead({ id: i + 1, name, score: 90 - i * 10, city: i === 3 ? "Laval" : "Montréal" }),
);
const health = { mode: "demo", gazetteer: { state: "missing", cities: 0 } } as Health;

let patches: { ids?: number[]; status?: string }[];
let fail: boolean;

beforeEach(() => {
  patches = [];
  fail = false;
  window.localStorage.clear();
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    addEventListener: () => {},
    removeEventListener: () => {},
  })) as unknown as typeof window.matchMedia;
  vi.spyOn(api, "PATCH").mockImplementation((async (_path: string, init: { body: object }) => {
    patches.push(init.body);
    return fail
      ? { error: { detail: "Database is down" }, response: new Response(null, { status: 500 }) }
      : { data: [], response: new Response() };
  }) as unknown as typeof api.PATCH);
});
afterEach(() => {
  dismissToast();
  vi.restoreAllMocks();
});

function setup(view: "map" | "table", rows: Lead[] = leads) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
  client.setQueryData(keys.run("run"), run);
  client.setQueryData(keys.leads("run"), rows);
  client.setQueryData(keys.health, health);
  client.setQueryData(keys.runs, [run]);
  const ui = (v: "map" | "table") => (
    <QueryClientProvider client={client}>
      <RunView id="run" search={DEFAULT_FILTERS} view={v} />
    </QueryClientProvider>
  );
  const result = render(ui(view));
  return { ...result, client, show: (v: "map" | "table") => result.rerender(ui(v)) };
}

const press = (key: string) => fireEvent.keyDown(window, { key });
const tick = (name: string) => fireEvent.click(screen.getByRole("checkbox", { name: `Select ${name}` }));
const footer = () => document.querySelector(".db-foot")!.textContent;

describe("RunView selection", () => {
  it("keeps the selection when the sort changes", () => {
    setup("table");
    tick("Alpha");
    tick("Bravo");
    fireEvent.change(screen.getByRole("combobox", { name: "Sort leads" }), { target: { value: "name" } });
    expect(footer()).toContain("2 selected of 4");
  });

  it("drops only the rows a filter hides, and they stay dropped when the filter is cleared", () => {
    setup("table");
    tick("Alpha");
    tick("Delta");
    fireEvent.click(
      within(screen.getByRole("complementary", { name: "Filters" })).getByLabelText(/Montréal/),
    );
    expect(footer()).toContain("1 selected of 3");
    fireEvent.click(
      within(screen.getByRole("complementary", { name: "Filters" })).getByLabelText(/Montréal/),
    );
    expect(footer()).toContain("1 selected of 4");
  });

  it("marks only the open lead with 1-5 when a place card is open, not the selection", async () => {
    setup("table");
    tick("Alpha");
    tick("Bravo");
    fireEvent.click(screen.getByRole("button", { name: "Delta" }));
    await act(async () => press("2"));
    expect(patches).toEqual([{ ids: [4], status: "contacted" }]);
  });

  it("marks only the lead under the cursor with 1-5 in map view", async () => {
    const { show } = setup("table");
    tick("Alpha");
    tick("Bravo");
    show("map");
    press("j");
    await act(async () => press("5"));
    expect(patches).toEqual([{ ids: [1], status: "lost" }]);
  });

  it("keeps the selection after a failed bulk save and clears it after a good one", async () => {
    setup("table");
    tick("Alpha");
    tick("Bravo");
    const bar = () => screen.getByRole("toolbar", { name: "Bulk actions" });
    fail = true;
    await act(async () => fireEvent.click(within(bar()).getByRole("button", { name: /Contacted/ })));
    expect(within(bar()).getByText("2 selected")).toBeInTheDocument();
    fail = false;
    await act(async () => fireEvent.click(within(bar()).getByRole("button", { name: /Contacted/ })));
    expect(screen.queryByRole("toolbar", { name: "Bulk actions" })).not.toBeInTheDocument();
  });
});

describe("RunView keys", () => {
  it("leaves e alone when the run has no leads", () => {
    setup("table", []);
    expect(press("e")).toBe(true);
  });

  it("lets the open Columns menu own the keyboard", () => {
    setup("table");
    fireEvent.click(screen.getByRole("button", { name: "Columns" }));
    expect(press("x")).toBe(true);
    expect(press("j")).toBe(true);
  });
});

describe("RunView missing run", () => {
  it("says the run does not exist when the API answers 404, with a way to all runs", async () => {
    vi.spyOn(api, "GET").mockResolvedValue({
      error: { detail: "No run run" },
      response: new Response(null, { status: 404 }),
    } as never);
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={client}>
        <RunView id="run" search={DEFAULT_FILTERS} view="table" />
      </QueryClientProvider>,
    );
    expect(await screen.findByRole("heading", { name: "This run does not exist" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "All runs" })).toHaveAttribute("href", "/runs");
  });
});

describe("RunView header", () => {
  it("marks sample data as free and hides a sub-second duration", () => {
    setup("table");
    const head = document.querySelector(".db-head")!;
    expect(within(head as HTMLElement).getByText("Sample data")).toBeInTheDocument();
    expect(head.querySelector(".meta")!.textContent).toMatch(/56 queries · free$/);
  });
});
