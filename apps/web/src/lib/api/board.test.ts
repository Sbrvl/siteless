import { describe, expect, it } from "vitest";
import { makeBoard, makePlace } from "@/test/place";
import { appendPage, moveCards, patchCard, stagesOf } from "./board";

const column = (board: ReturnType<typeof makeBoard>, status: string) =>
  board.columns.find((entry) => entry.status === status)!;
const names = (board: ReturnType<typeof makeBoard>, status: string) =>
  column(board, status).cards.map((card) => card.name);

describe("moveCards", () => {
  const board = makeBoard([
    makePlace({ id: 1, name: "Alpha", score: 90 }),
    makePlace({ id: 2, name: "Bravo", score: 80 }),
    makePlace({ id: 3, name: "Charlie", score: 70, status: "contacted" }),
    makePlace({ id: 4, name: "Delta", score: 60, status: "contacted", follow_up_at: "2026-12-20" }),
  ]);

  it("moves a card into the target column in board order and keeps both counts true", () => {
    const moved = moveCards(board, new Map([[2, "contacted"]]));
    expect(names(moved, "new")).toEqual(["Alpha"]);
    expect(column(moved, "new").count).toBe(1);
    // Delta has a follow-up date, so it stays first; Bravo outscores Charlie.
    expect(names(moved, "contacted")).toEqual(["Delta", "Bravo", "Charlie"]);
    expect(column(moved, "contacted").count).toBe(3);
    expect(column(moved, "contacted").cards[1].status).toBe("contacted");
  });

  it("is undone by moving the cards back to the stages they had", () => {
    const moves = new Map([
      [1, "won"],
      [3, "won"],
    ] as const);
    const before = stagesOf(board, [...moves.keys()]);
    expect(moveCards(moveCards(board, moves), before)).toEqual(board);
  });

  it("leaves the board as it is when nothing changes stage", () => {
    expect(moveCards(board, new Map([[1, "new"]]))).toBe(board);
    expect(moveCards(board, new Map([[99, "won"]]))).toBe(board);
  });
});

describe("appendPage", () => {
  it("adds the next cards and cursor, without repeating a card already shown", () => {
    const board = makeBoard([makePlace({ id: 1, name: "Alpha" })], { new: "c1" });
    const page = {
      status: "new" as const,
      count: 3,
      next_cursor: null,
      cards: [makePlace({ id: 1, name: "Alpha" }), makePlace({ id: 2, name: "Bravo" })],
    };
    const next = appendPage(board, page);
    expect(names(next, "new")).toEqual(["Alpha", "Bravo"]);
    expect(column(next, "new")).toMatchObject({ count: 3, next_cursor: null });
    expect(column(next, "won")).toBe(column(board, "won"));
  });
});

describe("appendPage after a move", () => {
  it("keeps board order when a card moved in by hand ranks after cards still to load", () => {
    const board = makeBoard(
      [makePlace({ id: 1, name: "Alpha", score: 90 }), makePlace({ id: 9, name: "Moved", score: 10 })],
      {
        new: "c1",
      },
    );
    const page = {
      status: "new" as const,
      count: 3,
      next_cursor: null,
      cards: [makePlace({ id: 2, name: "Bravo", score: 50 })],
    };
    expect(names(appendPage(board, page), "new")).toEqual(["Alpha", "Bravo", "Moved"]);
  });
});

describe("patchCard", () => {
  it("changes the card and re-sorts its column", () => {
    const board = makeBoard([
      makePlace({ id: 1, name: "Alpha", score: 90 }),
      makePlace({ id: 2, name: "Bravo" }),
    ]);
    const next = patchCard(board, 2, { follow_up_at: "2026-12-21" });
    expect(names(next, "new")).toEqual(["Bravo", "Alpha"]);
  });
});
