import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, fireEvent, render, renderHook, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, type Lead, type Place } from "@/lib/api/client";
import { keys } from "@/lib/api/queries";
import { useStatusChange } from "@/lib/api/status";
import { dismissToast, runToastAction } from "@/lib/toast";
import { PlaceCard } from "./place-card";

const lead = {
  id: 7,
  place_id: "ChIJsynthetic7",
  name: "Plomberie Exemple",
  category: "plumber",
  city: "Laval",
  score: 80,
  presence: "social_only",
  rating: 4.6,
  review_count: 58,
  reasons: ["Its only link is a Facebook page, so it needs a real site."],
  signals: [],
  website: "https://www.facebook.com/plomberieexemple",
  address: "1 Rue Test, Laval, QC",
  phone: null,
  phone_e164: "+14505550107",
  phone_display: "+1 450-555-0107",
  status: "new",
  note: "",
  follow_up_at: null,
  first_seen_at: "2026-12-18T10:00:00Z",
  last_seen_at: "2026-12-19T10:00:00Z",
} as unknown as Lead;

type Patch = { status?: string; note?: string; ids?: number[] };
let patches: Patch[];
let answers: ((place: Partial<Place> | Error) => void)[];

beforeEach(() => {
  patches = [];
  answers = [];
  vi.spyOn(api, "PATCH").mockImplementation((async (_path: string, init: { body: Patch }) => {
    patches.push(init.body);
    const place = await new Promise<Partial<Place> | Error>((resolve) => answers.push(resolve));
    if (place instanceof Error)
      return { error: { detail: place.message }, response: new Response(null, { status: 500 }) };
    return { data: { id: lead.id, status: "new", note: "", ...place }, response: new Response() };
  }) as unknown as typeof api.PATCH);
});
afterEach(() => {
  dismissToast();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

function Card({
  client,
  onStatus = vi.fn(),
  onClose = vi.fn(),
}: {
  client: QueryClient;
  onStatus?: () => void;
  onClose?: () => void;
}) {
  return (
    <QueryClientProvider client={client}>
      <ul>
        <li data-lead-id={lead.id}>
          <button type="button">{lead.name} row</button>
        </li>
      </ul>
      <PlaceCard
        lead={client.getQueryData<Lead[]>(keys.leads("run"))?.[0] ?? lead}
        runId="run"
        position={{ index: 2, total: 128 }}
        onPrevious={vi.fn()}
        onNext={vi.fn()}
        onClose={onClose}
        onStatus={onStatus}
      />
    </QueryClientProvider>
  );
}

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(keys.leads("run"), [lead]);
  const onStatus = vi.fn();
  const onClose = vi.fn();
  const view = render(<Card client={client} onStatus={onStatus} onClose={onClose} />);
  return { client, onStatus, onClose, view };
}

describe("PlaceCard", () => {
  it("moves focus into the card on open and back to the row on close", () => {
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

  it("shows the back bar position and the four actions the data allows", () => {
    setup();
    expect(screen.getByText("3 of 128")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Call" })).toHaveAttribute("href", "tel:+14505550107");
    expect(screen.getByRole("button", { name: "Copy phone" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Facebook" })).toHaveAttribute("href", lead.website);
    expect(screen.getByRole("link", { name: "Google Maps" })).toHaveAttribute(
      "href",
      "https://www.google.com/maps/place/?q=place_id:ChIJsynthetic7",
    );
    expect(screen.getByText("Social only: Facebook")).toBeInTheDocument();
  });

  it("hides actions whose data is missing instead of disabling them", () => {
    const client = new QueryClient();
    client.setQueryData(keys.leads("run"), [
      { ...lead, phone_e164: null, phone_display: null, website: null, place_id: null },
    ]);
    render(<Card client={client} />);
    for (const name of ["Call", "Copy phone", "Facebook", "Google Maps"]) {
      expect(screen.queryByRole("link", { name })).not.toBeInTheDocument();
      expect(screen.queryByRole("button", { name })).not.toBeInTheDocument();
    }
  });

  it("explains the score with the scorer's own sentences", () => {
    setup();
    expect(screen.getByRole("heading", { name: "Why 80" })).toBeInTheDocument();
    expect(screen.getByText(lead.reasons[0])).toBeInTheDocument();
  });

  it("sets the status from the segmented control", () => {
    const { onStatus } = setup();
    fireEvent.click(screen.getByRole("radio", { name: "Contacted" }));
    expect(onStatus).toHaveBeenCalledWith("contacted");
    expect(screen.getByRole("radio", { name: "New" })).toHaveAttribute("aria-checked", "true");
  });

  it("hints at the note with a neutral placeholder, not text that reads like a real note", () => {
    setup();
    expect(screen.getByRole("textbox", { name: "Note" })).toHaveAttribute("placeholder", "Add a note");
  });

  it("saves the note shortly after typing stops", async () => {
    vi.useFakeTimers();
    setup();
    fireEvent.change(screen.getByRole("textbox", { name: "Note" }), { target: { value: "Call back" } });
    expect(patches).toEqual([]);
    await act(async () => vi.advanceTimersByTime(600));
    expect(patches).toEqual([{ note: "Call back" }]);
    await act(async () => vi.advanceTimersByTime(10));
    expect(screen.getByText("Saving…")).toBeInTheDocument();
    await act(async () => answers[0]({ note: "Call back" }));
    await act(async () => vi.advanceTimersByTime(10));
    expect(screen.getByText("Note saved")).toBeInTheDocument();
  });

  it("saves an unsaved note when the card closes with Escape", async () => {
    const { client, view, onClose } = setup();
    fireEvent.change(screen.getByRole("textbox", { name: "Note" }), { target: { value: "Call back" } });
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
    view.rerender(<QueryClientProvider client={client}>{null}</QueryClientProvider>);
    await act(async () => {});
    expect(patches).toEqual([{ note: "Call back" }]);
  });
});

describe("useStatusChange", () => {
  const leads = [lead, { ...lead, id: 8, name: "Drain Vert" }, { ...lead, id: 9, name: "Robinet Royal" }];
  const statusOf = (client: QueryClient) =>
    client.getQueryData<Lead[]>(keys.leads("run"))?.map((l) => l.status);

  function hook() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    client.setQueryData(keys.leads("run"), leads);
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={client}>{children}</QueryClientProvider>
    );
    return { client, ...renderHook(() => useStatusChange("run"), { wrapper }) };
  }

  it("keeps a saved status when a leads refetch that started earlier comes back", async () => {
    const { client, result } = hook();
    let stale: (leads: Lead[]) => void = () => {};
    const refetch = client
      .fetchQuery({
        queryKey: keys.leads("run"),
        queryFn: () => new Promise<Lead[]>((resolve) => (stale = resolve)),
      })
      .catch(() => null);
    let done: Promise<boolean> = Promise.resolve(false);
    await act(async () => {
      done = result.current.change([7], "contacted");
    });
    expect(statusOf(client)?.[0]).toBe("contacted");
    await act(async () => answers[0]({ status: "contacted" }));
    await act(async () => {
      stale(leads);
      await refetch;
      await done;
    });
    expect(statusOf(client)?.[0]).toBe("contacted");
    expect(patches).toEqual([{ ids: [7], status: "contacted" }]);
  });

  it("marks a selection at once in one request, and rolls it all back when the save fails", async () => {
    const { client, result } = hook();
    let done: Promise<boolean> = Promise.resolve(false);
    await act(async () => {
      done = result.current.change([7, 8, 9], "won");
    });
    expect(statusOf(client)).toEqual(["won", "won", "won"]);
    expect(result.current.saving).toEqual({ count: 3, status: "won" });
    expect(patches).toEqual([{ ids: [7, 8, 9], status: "won" }]);
    await act(async () => {
      answers[0](new Error("The API answered 500"));
      await done;
    });
    expect(statusOf(client)).toEqual(["new", "new", "new"]);
    expect(result.current.saving).toBeNull();
  });

  it("refetches the leads after a save, whether it worked or not, and says which", async () => {
    const { client, result } = hook();
    const outcomes: boolean[] = [];
    for (const answer of [{ status: "won" } as const, new Error("The API answered 500")]) {
      client.setQueryData(keys.leads("run"), leads);
      expect(client.getQueryState(keys.leads("run"))?.isInvalidated).toBe(false);
      let done: Promise<boolean> = Promise.resolve(false);
      await act(async () => {
        done = result.current.change([7], "won");
      });
      await act(async () => {
        answers.at(-1)!(answer);
        outcomes.push(await done);
      });
      expect(client.getQueryState(keys.leads("run"))?.isInvalidated).toBe(true);
    }
    expect(outcomes).toEqual([true, false]);
  });

  it("undoes the last change, putting back each lead's own previous status", async () => {
    const { client, result } = hook();
    client.setQueryData<Lead[]>(keys.leads("run"), (all) =>
      all?.map((l) => (l.id === 8 ? { ...l, status: "lost" } : l)),
    );
    let done: Promise<boolean> = Promise.resolve(false);
    await act(async () => {
      done = result.current.change([7, 8], "contacted");
    });
    await act(async () => {
      answers[0]({ status: "contacted" });
      await done;
    });
    expect(statusOf(client)?.slice(0, 2)).toEqual(["contacted", "contacted"]);
    await act(async () => {
      expect(runToastAction()).toBe(true);
    });
    expect(statusOf(client)?.slice(0, 2)).toEqual(["new", "lost"]);
    expect(patches.slice(1)).toEqual([
      { ids: [7], status: "new" },
      { ids: [8], status: "lost" },
    ]);
  });
});
