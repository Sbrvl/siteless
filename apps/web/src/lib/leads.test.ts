import { describe, expect, it } from "vitest";
import type { Lead } from "@/lib/api/client";
import {
  cameraMove,
  DEFAULT_LEAD_FILTERS,
  facetCounts,
  filterChips,
  filterLeads,
  leadBounds,
  leadFiltersFor,
  leadsGeoJson,
  toggle,
} from "./leads";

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
  follow_up_at: null,
  first_seen_at: "2026-12-19T12:00:00Z",
  last_seen_at: "2026-12-19T12:00:00Z",
  is_new: true,
  has_photo: false,
  maps_url: null,
  osm_url: null,
  osm_id: null,
  source: "serper",
  ...overrides,
});

const leads = [
  lead({
    id: 1,
    name: "Bravo",
    score: 40,
    presence: "social_only",
    rating: null,
    review_count: 3,
    city: "Laval",
  }),
  lead({
    id: 2,
    name: "Alpha",
    score: 90,
    presence: "none",
    rating: 4.1,
    review_count: 80,
    city: "Montréal",
  }),
  lead({ id: 3, name: "Charlie", score: 10, presence: "has_site", rating: 4.9, review_count: 12, lat: null }),
  lead({
    id: 4,
    name: "Delta",
    score: 75,
    presence: "none",
    status: "won",
    is_new: false,
    category: "other",
  }),
];
const ids = (list: Lead[]) => list.map((l) => l.id);
const F = DEFAULT_LEAD_FILTERS;

describe("filterLeads", () => {
  it("sorts by score and hides leads that already have a site by default", () =>
    expect(ids(filterLeads(leads, F))).toEqual([2, 4, 1]));
  it("shows site-owning leads only when ticked", () =>
    expect(ids(filterLeads(leads, { ...F, presence: ["has_site"] }))).toEqual([3]));
  it("filters by several presences", () =>
    expect(ids(filterLeads(leads, { ...F, presence: ["social_only", "has_site"] }))).toEqual([1, 3]));
  it("filters by minimum score", () =>
    expect(ids(filterLeads(leads, { ...F, minScore: 40 }))).toEqual([2, 4, 1]));
  it("filters by minimum reviews", () =>
    expect(ids(filterLeads(leads, { ...F, minReviews: 12 }))).toEqual([2]));
  it("filters by minimum rating and drops unrated leads", () =>
    expect(ids(filterLeads(leads, { ...F, minRating: 4.2 }))).toEqual([4]));
  it("filters by status, city, category and new in this run", () => {
    expect(ids(filterLeads(leads, { ...F, statuses: ["won"] }))).toEqual([4]);
    expect(ids(filterLeads(leads, { ...F, cities: ["Montréal"] }))).toEqual([2]);
    expect(ids(filterLeads(leads, { ...F, categories: ["other"] }))).toEqual([4]);
    expect(ids(filterLeads(leads, { ...F, newOnly: true }))).toEqual([2, 1]);
  });
  it("sorts by name", () => expect(ids(filterLeads(leads, { ...F, sort: "name" }))).toEqual([2, 1, 4]));
  it("puts unrated leads last when sorting by rating", () =>
    expect(ids(filterLeads(leads, { ...F, sort: "rating" }))).toEqual([4, 2, 1]));
  it("does not mutate its input", () => {
    filterLeads(leads, { ...F, sort: "name" });
    expect(ids(leads)).toEqual([1, 2, 3, 4]);
  });
});

describe("facetCounts", () => {
  it("counts each option with every other filter applied, so ticking it shows that many", () => {
    const counts = facetCounts(leads, { ...F, minScore: 40 });
    // Presence ignores its own filter: the site-owning lead scores 10, so the score filter drops it.
    expect(Object.fromEntries(counts.presence)).toEqual({ social_only: 1, none: 2 });
    expect(Object.fromEntries(counts.status)).toEqual({ new: 2, won: 1 });
    expect(counts.newCount).toBe(2);
  });

  it("does not let a facet's own selection shrink its counts", () => {
    const counts = facetCounts(leads, { ...F, statuses: ["won"] });
    expect(Object.fromEntries(counts.status)).toEqual({ new: 2, won: 1 });
  });

  it("lists every city in the run, most common first, keeping values filtered to zero", () => {
    const counts = facetCounts(leads, { ...F, presence: ["social_only"] });
    expect(counts.city).toEqual([
      ["Laval", 1],
      ["Montréal", 0],
    ]);
  });
});

describe("filterChips", () => {
  it("writes applied filters as chips, each clearing only its own filter", () => {
    const chips = filterChips({
      ...F,
      minScore: 70,
      statuses: ["new"],
      cities: ["Cuauhtémoc", "Benito Juárez"],
    });
    expect(chips.map((chip) => `${chip.label} ${chip.value}`)).toEqual([
      "Score ≥ 70",
      "Status New",
      "City Cuauhtémoc, Benito Juárez",
    ]);
    expect(chips[2].clear).toEqual({ cities: [] });
  });

  it("has no chips for the defaults", () => expect(filterChips(F)).toEqual([]));
});

describe("toggle", () => {
  it("adds and removes", () => {
    expect(toggle(["a"], "b")).toEqual(["a", "b"]);
    expect(toggle(["a", "b"], "a")).toEqual(["b"]);
  });
});

describe("leadFiltersFor", () => {
  it("applies the filters a search URL carried to the run's leads", () => {
    expect(leadFiltersFor({ presence: "social", minReviews: 10, minRating: 4 })).toEqual({
      ...F,
      presence: ["social_only"],
      minReviews: 10,
      minRating: 4,
    });
    expect(leadFiltersFor({ presence: "either", minReviews: 0, minRating: 0 })).toEqual(F);
  });
});

describe("map helpers", () => {
  it("skips leads without coordinates and marks presence and fresh arrivals", () => {
    const { features } = leadsGeoJson(leads, new Set([2]));
    expect(features).toHaveLength(3);
    expect(features.find((f) => f.properties.id === 2)?.properties).toEqual({
      id: 2,
      presence: "none",
      fresh: true,
    });
  });
  it("bounds the located leads", () =>
    expect(leadBounds([lead({ lat: 45, lng: -74 }), lead({ lat: 46, lng: -73 })])).toEqual([
      [-74, 45],
      [-73, 46],
    ]));
  it("has no bounds without coordinates", () => expect(leadBounds([lead({ lat: null })])).toBeNull());
});

describe("cameraMove", () => {
  const still = { cardOpen: false, leadsChanged: false, insetChanged: false, hasCursor: false };
  it("keeps an open lead in view", () => expect(cameraMove({ ...still, cardOpen: true })).toBe("reveal"));
  it("follows arrivals after a card was opened and closed", () =>
    expect(cameraMove({ ...still, hasCursor: true, leadsChanged: true })).toBe("follow"));
  it("stays put when a card closes and the sheet shrinks", () => {
    expect(cameraMove({ ...still, hasCursor: true })).toBeNull();
    expect(cameraMove({ ...still, hasCursor: true, insetChanged: true })).toBeNull();
  });
  it("refits when the sheet moves before any lead was picked", () =>
    expect(cameraMove({ ...still, insetChanged: true })).toBe("follow"));
});
