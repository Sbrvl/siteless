import { describe, expect, it } from "vitest";
import { boardSearch, parseBoardParams } from "./use-board-params";

describe("board URL state", () => {
  it("reads the filters, falling back to every place on bad values", () => {
    expect(parseBoardParams(new URLSearchParams("q=dubois&presence=lead&list=3"))).toEqual({
      presence: "lead",
      listId: 3,
      q: "dubois",
    });
    expect(parseBoardParams(new URLSearchParams("presence=bogus&list=-2"))).toEqual({
      presence: "any",
      listId: null,
      q: "",
    });
  });

  it("round-trips and leaves defaults out of the URL", () => {
    const filters = { presence: "none" as const, listId: 5, q: " gagnon " };
    expect(boardSearch(filters)).toBe("?q=gagnon&presence=none&list=5");
    expect(parseBoardParams(new URLSearchParams(boardSearch(filters).slice(1))).listId).toBe(5);
    expect(boardSearch({ presence: "any", listId: null, q: "" })).toBe("");
  });
});
