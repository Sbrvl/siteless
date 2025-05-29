import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, type Lead, type Place } from "@/lib/api/client";
import { keys } from "@/lib/api/queries";
import { LeadPanel } from "./lead-panel";

const lead = {
  id: 7,
  name: "Plomberie Exemple",
  category: "plumber",
  city: "Laval",
  score: 80,
  presence: "none",
  rating: null,
  review_count: 0,
  reasons: [],
  signals: [],
  website: null,
  address: "1 Rue Test, Laval, QC",
  phone: null,
  phone_e164: null,
  status: "new",
  note: "",
} as unknown as Lead;

type Patch = { status?: string; note?: string };
let patches: Patch[];
let answer: (place: Partial<Place>) => void;

beforeEach(() => {
  patches = [];
  vi.spyOn(api, "PATCH").mockImplementation((async (_path: string, init: { body: Patch }) => {
    patches.push(init.body);
    const place = await new Promise<Partial<Place>>((resolve) => (answer = resolve));
    return { data: { id: lead.id, status: "new", note: "", ...place }, response: new Response() };
  }) as unknown as typeof api.PATCH);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(keys.leads("run"), [lead]);
  const onClose = vi.fn();
  const view = render(
    <QueryClientProvider client={client}>
      <ul>
        <li data-lead-id={lead.id}>
          <button type="button">{lead.name} row</button>
        </li>
      </ul>
      <LeadPanel lead={lead} runId="run" onClose={onClose} />
    </QueryClientProvider>,
  );
  return { client, onClose, view };
}

const statusOf = (client: QueryClient) => client.getQueryData<Lead[]>(keys.leads("run"))?.[0].status;

describe("LeadPanel", () => {
  it("moves focus into the panel on open and back to the row on close", () => {
    const { view } = setup();
    expect(screen.getByRole("heading", { level: 2, name: lead.name })).toHaveFocus();
    view.rerender(
      <QueryClientProvider client={new QueryClient()}>
        <ul>
          <li data-lead-id={lead.id}>
            <button type="button">{lead.name} row</button>
          </li>
        </ul>
      </QueryClientProvider>,
    );
    expect(screen.getByRole("button", { name: `${lead.name} row` })).toHaveFocus();
  });

  it("saves the note shortly after typing stops", async () => {
    vi.useFakeTimers();
    setup();
    fireEvent.change(screen.getByRole("textbox", { name: "Note" }), { target: { value: "Call back" } });
    expect(patches).toEqual([]);
    await act(async () => vi.advanceTimersByTime(800));
    expect(patches).toEqual([{ note: "Call back" }]);
    await act(async () => vi.advanceTimersByTime(10));
    expect(screen.getByText("Saving…")).toBeInTheDocument();
  });

  it("saves an unsaved note when the panel closes with Escape", async () => {
    const { client, view } = setup();
    fireEvent.change(screen.getByRole("textbox", { name: "Note" }), { target: { value: "Call back" } });
    fireEvent.keyDown(window, { key: "Escape" });
    view.rerender(<QueryClientProvider client={client}>{null}</QueryClientProvider>);
    await act(async () => {});
    expect(patches).toEqual([{ note: "Call back" }]);
  });

  it("keeps a saved status when a leads refetch that started earlier comes back", async () => {
    const { client } = setup();
    let stale: (leads: Lead[]) => void = () => {};
    const refetch = client
      .fetchQuery({
        queryKey: keys.leads("run"),
        queryFn: () => new Promise<Lead[]>((resolve) => (stale = resolve)),
      })
      .catch(() => null);
    fireEvent.change(screen.getByRole("combobox", { name: "Status" }), { target: { value: "contacted" } });
    await act(async () => {});
    expect(statusOf(client)).toBe("contacted");
    await act(async () => answer({ status: "contacted" }));
    await act(async () => {
      stale([lead]);
      await refetch;
    });
    expect(statusOf(client)).toBe("contacted");
    // The save settles on a later tick than the refetch; wait for it instead of racing it.
    expect(await screen.findByText("Saved")).toBeInTheDocument();
  });
});
