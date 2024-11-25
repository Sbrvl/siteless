import { describe, expect, it } from "vitest";
import { boardSearch, parseBoardParams } from "./use-board-params";

describe("board URL state", () => {
  it("reads filters and view, falling back to defaults on bad values", () => {
    expect(parseBoardParams(new URLSearchParams("view=follow-ups&q=dubois&presence=any&list=3"))).toEqual({
      view: "follow-ups",
      filters: { presence: "any", listId: 3, q: "dubois" },
    });
    expect(parseBoardParams(new URLSearchParams("view=x&presence=bogus&list=-2"))).toEqual({
      view: "board",
      filters: { presence: "lead", listId: null, q: "" },
    });
  });

  it("round-trips and leaves defaults out of the URL", () => {
    const state = {
      view: "board" as const,
      filters: { presence: "none" as const, listId: 5, q: " gagnon " },
    };
    expect(boardSearch(state)).toBe("?q=gagnon&presence=none&list=5");
    expect(parseBoardParams(new URLSearchParams(boardSearch(state).slice(1))).filters.listId).toBe(5);
    expect(boardSearch({ view: "board", filters: { presence: "lead", listId: null, q: "" } })).toBe("");
  });
});
