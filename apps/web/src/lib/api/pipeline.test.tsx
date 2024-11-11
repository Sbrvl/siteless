import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { dismissToast, runToastAction } from "@/lib/toast";
import { makeBoard, makePlace } from "@/test/place";
import type { Board } from "./board";
import { api } from "./client";
import { boardExportHref, boardKeys, useMoveCards, usePipeline, type BoardFilters } from "./pipeline";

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

describe("usePipeline", () => {
  it("pages one column after its cursor and appends the cards", async () => {
    const first = makeBoard([makePlace({ id: 1, name: "Alpha", score: 90 })], { new: "cursor-1" });
    first.columns[0].count = 2;
    const get = vi
      .spyOn(api, "GET")
      .mockImplementation(((path: string) =>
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
