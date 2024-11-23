import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "./client";
import { dismissToast } from "@/lib/toast";
import { makeBoard, makePlace } from "@/test/place";
import { moveCards, type Board } from "./board";
import { useFollowUps, useSetFollowUp } from "./follow-ups";
import { boardKeys, type BoardFilters } from "./pipeline";

const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>
);

afterEach(() => {
  vi.restoreAllMocks();
  dismissToast();
});

describe("useFollowUps", () => {
  it("waits for the browser's date before asking (none during hydration)", () => {
    const get = vi.spyOn(api, "GET");
    const { result } = renderHook(() => useFollowUps("today", ""), { wrapper });
    expect(get).not.toHaveBeenCalled();
    expect(result.current.fetchStatus).toBe("idle");
  });
});

describe("useSetFollowUp", () => {
  it("on failure puts back only this place's date, keeping changes made meanwhile", async () => {
    const filters: BoardFilters = { presence: "lead", listId: null, q: "" };
    const alpha = makePlace({ id: 1, name: "Alpha", follow_up_at: "2026-12-18" });
    const bravo = makePlace({ id: 2, name: "Bravo" });
    const client = new QueryClient();
    client.setQueryData(boardKeys.board(filters), makeBoard([alpha, bravo]));
    let answer!: () => void;
    vi.spyOn(api, "PATCH").mockImplementation(
      () =>
        new Promise((resolve) => {
          answer = () =>
            resolve({
              error: { detail: "Database is down" },
              response: new Response(null, { status: 500 }),
            } as never);
        }),
    );
    const { result } = renderHook(() => useSetFollowUp(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    });

    let saved!: Promise<boolean>;
    act(() => void (saved = result.current(alpha, null)));
    await vi.waitFor(() => expect(answer).toBeTypeOf("function"));
    // Another change lands while the follow-up is saving: Bravo moves to Won.
    client.setQueryData<Board>(
      boardKeys.board(filters),
      (board) => board && moveCards(board, new Map([[2, "won"]])),
    );
    await act(async () => {
      answer();
      await saved;
    });

    const board = client.getQueryData<Board>(boardKeys.board(filters))!;
    const card = (id: number) =>
      board.columns.flatMap((column) => column.cards).find((entry) => entry.id === id)!;
    expect(card(1).follow_up_at).toBe("2026-12-18");
    expect(card(2).status).toBe("won");
  });
});
