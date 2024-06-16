import { describe, expect, it } from "vitest";
import { DEFAULT_FILTERS, describeFilters, planHref } from "./search";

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
