import { describe, expect, it } from "vitest";
import { searchTarget } from "./use-search-actions";

describe("searchTarget", () => {
  it("plans a named place", () => {
    expect(searchTarget("plumbers", "Lisbon", null)).toBe("/?niche=plumbers&where=Lisbon");
  });

  it("plans the map on screen when no place is named and the view is one area", () => {
    expect(searchTarget("roofers", "", [-73.7, 45.45, -73.5, 45.55])).toMatch(
      /^\/\?niche=roofers&area=45\.5/,
    );
  });

  it("asks to zoom in when the view is too wide, or unknown", () => {
    expect(searchTarget("roofers", "", [-80, 40, -60, 50])).toEqual({
      error: expect.stringMatching(/Zoom in/),
    });
    expect(searchTarget("roofers", "", null)).toEqual({ error: expect.stringMatching(/Zoom in/) });
  });
});
