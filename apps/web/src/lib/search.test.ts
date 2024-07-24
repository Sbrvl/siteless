import { describe, expect, it } from "vitest";
import { DEFAULT_FILTERS, describeFilters, hasFilters, parseFilters, planHref, runHref } from "./search";

describe("planHref", () => {
  it("encodes niche and place only when filters are default", () => {
    expect(planHref({ niche: "coiffeurs", where: "Sherbrooke, QC", filters: DEFAULT_FILTERS })).toBe(
      "/plan?niche=coiffeurs&where=Sherbrooke%2C+QC",
    );
  });

  it("adds changed filters", () => {
    const filters = { presence: "social" as const, minReviews: 10, minRating: 4 };
    expect(planHref({ niche: "bakeries", where: "Halifax", filters })).toBe(
      "/plan?niche=bakeries&where=Halifax&presence=social&minReviews=10&minRating=4",
    );
  });
});

describe("describeFilters", () => {
  it("summarises defaults and changes", () => {
    expect(describeFilters(DEFAULT_FILTERS)).toBe("Any rating · Any size");
    expect(describeFilters({ presence: "none", minReviews: 25, minRating: 4.5 })).toBe(
      "No site · 4.5+ stars · 25+ reviews",
    );
  });
});

describe("runHref", () => {
  it("carries changed filters to the run page", () => {
    expect(runHref("abc", DEFAULT_FILTERS)).toBe("/runs/abc");
    expect(runHref("abc", { presence: "none", minReviews: 10, minRating: 4 })).toBe(
      "/runs/abc?presence=none&minReviews=10&minRating=4",
    );
  });
});

describe("hasFilters", () => {
  it("is false only for the defaults", () => {
    expect(hasFilters(DEFAULT_FILTERS)).toBe(false);
    expect(hasFilters({ ...DEFAULT_FILTERS, minRating: 4 })).toBe(true);
  });
});

describe("parseFilters", () => {
  it("reads back what planHref wrote", () => {
    expect(parseFilters({ niche: "x", presence: "social", minReviews: "10", minRating: "4.5" })).toEqual({
      presence: "social",
      minReviews: 10,
      minRating: 4.5,
    });
  });

  it("falls back to the defaults for missing or malformed values", () => {
    expect(parseFilters({})).toEqual(DEFAULT_FILTERS);
    expect(parseFilters({ presence: "toString", minReviews: "-3", minRating: "9" })).toEqual(DEFAULT_FILTERS);
    expect(parseFilters({ presence: ["none", "social"], minReviews: "abc" }).presence).toBe("none");
  });
});
