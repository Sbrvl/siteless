import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { dismissToast, runToastAction, useToast } from "@/lib/toast";
import { makeBoard, makePlace } from "@/test/place";
import type { Board } from "./board";
import { api } from "./client";
import {
  boardExportHref,
  boardKeys,
  exportSelection,
  useMoveCards,
  usePipeline,
  type BoardFilters,
} from "./pipeline";

const filters: BoardFilters = { presence: "lead", listId: null, q: "" };
const ok = <T,>(data: T) => ({ data, error: undefined, response: new Response() });
const fail = (detail: string, status = 500) => ({
  data: undefined,
  error: { detail },
  response: new Response(null, { status }),
});

function setup(board: Board) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(boardKeys.board(filters), board);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { client, wrapper, board: () => client.getQueryData<Board>(boardKeys.board(filters))! };
}

const stageOf = (board: Board, id: number) =>
  board.columns.find((column) => column.cards.some((card) => card.id === id))?.status;

afterEach(() => {
  vi.restoreAllMocks();
  dismissToast();
});

describe("useMoveCards", () => {
  const alpha = makePlace({ id: 1, name: "Alpha" });
  const start = makeBoard([alpha, makePlace({ id: 2, name: "Bravo", status: "won" })]);

  it("moves the card at once and saves it with one bulk request", async () => {
    let answer!: () => void;
    const patch = vi
      .spyOn(api, "PATCH")
      .mockImplementation(() => new Promise((resolve) => (answer = () => resolve(ok([]) as never))));
    const { wrapper, board } = setup(start);
    const { result } = renderHook(() => useMoveCards(filters), { wrapper });

    let saved!: Promise<boolean>;
    act(() => void (saved = result.current([alpha], "contacted")));
    await waitFor(() => expect(stageOf(board(), 1)).toBe("contacted"));
    expect(patch).toHaveBeenCalledWith("/places", { body: { ids: [1], status: "contacted" } });
    answer();
    await expect(saved).resolves.toBe(true);
    expect(board().columns.find((c) => c.status === "contacted")!.count).toBe(1);
  });

  it("puts the card back when the save fails, and offers Retry", async () => {
    vi.spyOn(api, "PATCH").mockResolvedValue(fail("Database is down") as never);
    const { wrapper, board } = setup(start);
    const { result } = renderHook(() => useMoveCards(filters), { wrapper });

    await act(async () => expect(await result.current([alpha], "meeting")).toBe(false));
    expect(stageOf(board(), 1)).toBe("new");
    expect(board()).toEqual(start);
  });

  it("undoes a move from the toast, back to the card's own stage", async () => {
    const patch = vi.spyOn(api, "PATCH").mockResolvedValue(ok([]) as never);
    const { wrapper, board } = setup(start);
    const { result } = renderHook(() => useMoveCards(filters), { wrapper });

    await act(async () => void (await result.current([alpha], "lost")));
    expect(stageOf(board(), 1)).toBe("lost");
    await act(async () => void runToastAction());
    await waitFor(() => expect(stageOf(board(), 1)).toBe("new"));
    expect(patch).toHaveBeenLastCalledWith("/places", { body: { ids: [1], status: "new" } });
  });
});

describe("useMoveCards with overlapping moves", () => {
  const alpha = makePlace({ id: 1, name: "Alpha" });
  const bravo = makePlace({ id: 2, name: "Bravo" });
  const start = makeBoard([alpha, bravo]);

  /** PATCH answers held until the test settles them, in the order they were sent. */
  function heldPatches() {
    const held: { body: unknown; settle: (ok: boolean) => void }[] = [];
    const patch = vi.spyOn(api, "PATCH").mockImplementation(
      ((_path: string, init: { body: unknown }) =>
        new Promise((resolve) =>
          held.push({
            body: init.body,
            settle: (fine) => resolve((fine ? ok([]) : fail("Database is down")) as never),
          }),
        )) as never,
    );
    return { held, patch };
  }

  it("sends a fast 2 then 3 one after the other, so the server ends on the last", async () => {
    const { held } = heldPatches();
    const { wrapper, board } = setup(start);
    const { result } = renderHook(() => useMoveCards(filters), { wrapper });

    act(() => void result.current([alpha], "contacted"));
    await waitFor(() => expect(held).toHaveLength(1));
    act(() => void result.current([{ ...alpha, status: "contacted" }], "meeting"));
    await waitFor(() => expect(stageOf(board(), 1)).toBe("meeting"));
    expect(held).toHaveLength(1);
    await act(async () => held[0].settle(true));
    await waitFor(() => expect(held).toHaveLength(2));
    expect(held.map((entry) => entry.body)).toEqual([
      { ids: [1], status: "contacted" },
      { ids: [1], status: "meeting" },
    ]);
    await act(async () => held[1].settle(true));
    expect(stageOf(board(), 1)).toBe("meeting");
  });

  it("refetches the board when an earlier move fails after a later one, instead of replaying a stale snapshot", async () => {
    const { held } = heldPatches();
    const server = makeBoard([{ ...alpha, status: "meeting" }, bravo]);
    const get = vi.spyOn(api, "GET").mockResolvedValue(ok(start) as never);
    const { wrapper, board } = setup(start);
    // The board on screen observes the query, so invalidating it refetches.
    const { result } = renderHook(() => ({ move: useMoveCards(filters), view: usePipeline(filters) }), {
      wrapper,
    });
    await waitFor(() => expect(result.current.view.isFetching).toBe(false));
    get.mockClear().mockResolvedValue(ok(server) as never);

    act(() => void result.current.move([alpha], "contacted"));
    act(() => void result.current.move([{ ...alpha, status: "contacted" }], "meeting"));
    await waitFor(() => expect(held).toHaveLength(1));
    await act(async () => held[0].settle(false));
    await waitFor(() => expect(held).toHaveLength(2));
    expect(stageOf(board(), 1)).toBe("meeting");
    await act(async () => held[1].settle(true));
    await waitFor(() => expect(get).toHaveBeenCalledWith("/pipeline", expect.anything()));
    expect(stageOf(board(), 1)).toBe("meeting");
  });

  it("queues an Undo behind a move that is still saving", async () => {
    const { held } = heldPatches();
    const { wrapper, board } = setup(start);
    const { result } = renderHook(() => useMoveCards(filters), { wrapper });

    let first!: Promise<boolean>;
    act(() => void (first = result.current([alpha], "won")));
    await waitFor(() => expect(held).toHaveLength(1));
    await act(async () => {
      held[0].settle(true);
      await first;
    });
    act(() => void result.current([bravo], "lost"));
    await waitFor(() => expect(held).toHaveLength(2));
    await act(async () => void runToastAction());
    await waitFor(() => expect(stageOf(board(), 1)).toBe("new"));
    expect(held).toHaveLength(2);
    await act(async () => held[1].settle(true));
    await waitFor(() => expect(held).toHaveLength(3));
    expect(held[2].body).toEqual({ ids: [1], status: "new" });
  });
});

describe("useMoveCards when only part of a save commits", () => {
  it("refetches the board in view after an Undo that half failed and names the failure", async () => {
    const alpha = makePlace({ id: 1, name: "Alpha", status: "new" });
    const bravo = makePlace({ id: 2, name: "Bravo", status: "contacted" });
    const start = makeBoard([alpha, bravo]);
    // Undo sends one request per original stage: the server takes Bravo's and refuses Alpha's.
    const server = makeBoard([{ ...alpha, status: "lost" }, bravo]);
    vi.spyOn(api, "PATCH").mockImplementation(((_path: string, init: { body: { status: string } }) =>
      Promise.resolve(init.body.status === "new" ? fail("Database is down") : ok([]))) as never);
    const get = vi.spyOn(api, "GET").mockResolvedValue(ok(start) as never);
    const { wrapper, board } = setup(start);
    const { result } = renderHook(
      () => ({ move: useMoveCards(filters), view: usePipeline(filters), toast: useToast() }),
      { wrapper },
    );
    await waitFor(() => expect(result.current.view.isFetching).toBe(false));

    await act(async () => void (await result.current.move([alpha, bravo], "lost")));
    get.mockClear().mockResolvedValue(ok(server) as never);
    await act(async () => void runToastAction());

    await waitFor(() => expect(get).toHaveBeenCalledWith("/pipeline", expect.anything()));
    await waitFor(() => expect(board()).toEqual(server));
    expect(result.current.toast?.message).toMatch(/^Could not undo: Database is down/);
  });
});

describe("usePipeline", () => {
  it("pages one column after its cursor and appends the cards", async () => {
    const first = makeBoard([makePlace({ id: 1, name: "Alpha", score: 90 })], { new: "cursor-1" });
    first.columns[0].count = 2;
    const get = vi.spyOn(api, "GET").mockImplementation(((path: string) =>
      Promise.resolve(
        path === "/pipeline"
          ? ok(first)
          : ok({
              status: "new",
              count: 2,
              next_cursor: null,
              cards: [makePlace({ id: 2, name: "Bravo" })],
            }),
      )) as never);
    const { wrapper, board } = setup(first);
    const { result } = renderHook(() => usePipeline(filters), { wrapper });
    await waitFor(() => expect(result.current.isFetching).toBe(false));

    await act(async () => void (await result.current.loadMore("new")));
    expect(get).toHaveBeenCalledWith("/pipeline/columns/{status}", {
      params: { path: { status: "new" }, query: { presence: "lead", cursor: "cursor-1", limit: 30 } },
    });
    expect(board().columns[0].cards.map((card) => card.name)).toEqual(["Alpha", "Bravo"]);
    expect(board().columns[0].next_cursor).toBeNull();

    get.mockClear();
    await act(async () => void (await result.current.loadMore("new")));
    expect(get).not.toHaveBeenCalledWith("/pipeline/columns/{status}", expect.anything());
  });
});

describe("boardExportHref", () => {
  it("carries the board's filters and the format, leaving out empty ones", () => {
    expect(boardExportHref({ presence: "any", listId: 4, q: " dubois " }, "hubspot")).toBe(
      "/api/pipeline/export?format=hubspot&presence=any&list_id=4&q=dubois",
    );
    expect(boardExportHref(filters, "csv")).toBe("/api/pipeline/export?format=csv&presence=lead");
  });
});

describe("exportSelection", () => {
  it("posts every selected id in the body, past the 500-id cap and a URL's length", async () => {
    const ids = Array.from({ length: 1200 }, (_, i) => i + 1);
    const file = new Blob(["name\n"]);
    const response = new Response(null, {
      headers: { "content-disposition": 'attachment; filename="siteless-pipeline-selection.csv"' },
    });
    const post = vi.spyOn(api, "POST").mockResolvedValue({ data: file, error: undefined, response } as never);
    await expect(exportSelection(ids, "hubspot")).resolves.toEqual({
      file,
      name: "siteless-pipeline-selection.csv",
    });
    expect(post).toHaveBeenCalledOnce();
    expect(post).toHaveBeenCalledWith("/pipeline/export", {
      params: { query: { format: "hubspot" } },
      body: { ids, crm: true },
      parseAs: "blob",
    });
  });

  it("names a HubSpot file as the API does when the header has no file name", async () => {
    vi.spyOn(api, "POST").mockResolvedValue(ok(new Blob([])) as never);
    await expect(exportSelection([1], "hubspot")).resolves.toMatchObject({
      name: "siteless-pipeline-selection.hubspot.csv",
    });
  });

  it("throws the API's message when the export fails", async () => {
    vi.spyOn(api, "POST").mockResolvedValue(fail("ids is too long", 422) as never);
    await expect(exportSelection([1], "csv")).rejects.toThrow("ids is too long");
  });
});
