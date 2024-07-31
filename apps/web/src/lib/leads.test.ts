import { describe, expect, it } from "vitest";
import type { Lead } from "@/lib/api/client";
import { DEFAULT_LEAD_FILTERS, filterLeads, leadBounds, leadFiltersFor, leadsGeoJson } from "./leads";

const lead = (overrides: Partial<Lead>): Lead => ({
  id: 1,
  place_id: null,
  name: "Plomberie Exemple",
  address: "1 Rue Test, Laval, QC",
  city: "Laval",
  region: "QC",
  country: "CA",
  lat: 45.5,
  lng: -73.7,
  phone: "(450) 555-0100",
  phone_e164: "+14505550100",
  phone_display: "+1 450-555-0100",
  website: null,
  presence: "none",
  signals: [],
  category: "plumber",
  rating: 4.5,
  review_count: 10,
  score: 50,
  reasons: [],
  status: "new",
  note: "",
  first_seen_at: "2026-12-19T12:00:00Z",
  last_seen_at: "2026-12-19T12:00:00Z",
  is_new: true,
  ...overrides,
});

const leads = [
  lead({ id: 1, name: "Bravo", score: 40, presence: "social_only", rating: null, review_count: 3 }),
  lead({ id: 2, name: "Alpha", score: 90, presence: "none", rating: 4.1, review_count: 80 }),
  lead({ id: 3, name: "Charlie", score: 10, presence: "has_site", rating: 4.9, review_count: 12, lat: null }),
];
const ids = (list: Lead[]) => list.map((l) => l.id);

describe("filterLeads", () => {
  it("sorts by score by default", () =>
    expect(ids(filterLeads(leads, DEFAULT_LEAD_FILTERS))).toEqual([2, 1, 3]));
  it("filters by presence", () =>
    expect(ids(filterLeads(leads, { ...DEFAULT_LEAD_FILTERS, presence: "social_only" }))).toEqual([1]));
  it("filters by minimum score", () =>
    expect(ids(filterLeads(leads, { ...DEFAULT_LEAD_FILTERS, minScore: 40 }))).toEqual([2, 1]));
  it("filters by minimum reviews", () =>
    expect(ids(filterLeads(leads, { ...DEFAULT_LEAD_FILTERS, minReviews: 12 }))).toEqual([2, 3]));
  it("filters by minimum rating and drops unrated leads", () =>
    expect(ids(filterLeads(leads, { ...DEFAULT_LEAD_FILTERS, minRating: 4.5 }))).toEqual([3]));
  it("sorts by name", () =>
    expect(ids(filterLeads(leads, { ...DEFAULT_LEAD_FILTERS, sort: "name" }))).toEqual([2, 1, 3]));
  it("puts unrated leads last when sorting by rating", () =>
    expect(ids(filterLeads(leads, { ...DEFAULT_LEAD_FILTERS, sort: "rating" }))).toEqual([3, 2, 1]));
  it("does not mutate its input", () => {
    filterLeads(leads, { ...DEFAULT_LEAD_FILTERS, sort: "name" });
    expect(ids(leads)).toEqual([1, 2, 3]);
  });
});

describe("leadFiltersFor", () => {
  it("applies the search's filters to the run's lead list", () => {
    expect(leadFiltersFor({ presence: "social", minReviews: 10, minRating: 4 })).toEqual({
      ...DEFAULT_LEAD_FILTERS,
      presence: "social_only",
      minReviews: 10,
      minRating: 4,
    });
    expect(leadFiltersFor({ presence: "either", minReviews: 0, minRating: 0 })).toEqual(DEFAULT_LEAD_FILTERS);
  });
});

describe("map helpers", () => {
  it("skips leads without coordinates", () => expect(leadsGeoJson(leads).features).toHaveLength(2));
  it("bounds the located leads", () =>
    expect(leadBounds([lead({ lat: 45, lng: -74 }), lead({ lat: 46, lng: -73 })])).toEqual([
      [-74, 45],
      [-73, 46],
    ]));
  it("has no bounds without coordinates", () => expect(leadBounds([lead({ lat: null })])).toBeNull());
});
