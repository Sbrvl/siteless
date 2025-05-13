import { describe, expect, it } from "vitest";
import { makeLead } from "@/test/lead";
import { applyResults, mapPlaces, runCounts, stepId } from "./results";

const DEFAULT = { leads: true, rated: false, phone: false, fresh: false };
const places = [
  makeLead({ id: 1, score: 50, rating: 4.5, review_count: 10, lat: 45.5, lng: -73.6 }),
  makeLead({
    id: 2,
    score: 90,
    rating: 3.2,
    review_count: 80,
    presence: "social_only",
    lat: 45.9,
    lng: -73.6,
  }),
  makeLead({ id: 3, score: 0, presence: "has_site", status: "won" }),
  makeLead({ id: 4, score: 70, phone: null, phone_e164: null, status: "contacted", rating: null }),
];
const ids = (rows: { id: number }[]) => rows.map((row) => row.id);

describe("applyResults", () => {
  it("shows leads only, best match first, by default", () => {
    expect(ids(applyResults(places, DEFAULT, "best"))).toEqual([2, 4, 1]);
  });

  it("adds places with a website when leads only is off", () => {
    expect(ids(applyResults(places, { ...DEFAULT, leads: false }, "best"))).toEqual([2, 4, 1, 3]);
  });

  it.each([
    ["rated", [1]],
    ["phone", [2, 1]],
    ["fresh", [2, 1]],
  ] as const)("narrows with %s", (pill, expected) => {
    expect(ids(applyResults(places, { ...DEFAULT, [pill]: true }, "best"))).toEqual(expected);
  });

  it("sorts by rating with unrated last, by reviews, and by distance from the centre", () => {
    expect(ids(applyResults(places, DEFAULT, "rating"))).toEqual([1, 2, 4]);
    expect(ids(applyResults(places, DEFAULT, "reviews"))).toEqual([2, 1, 4]);
    expect(ids(applyResults(places, DEFAULT, "distance", { lat: 45.9, lng: -73.6 }))[0]).toBe(2);
  });
});

describe("runCounts", () => {
  it("counts leads by presence, worked places, and every place seen", () => {
    expect(runCounts(places)).toEqual({ none: 2, social: 1, contacted: 2, seen: 4 });
  });
});

describe("mapPlaces", () => {
  it("leaves out places without coordinates", () => {
    expect(mapPlaces([makeLead({ id: 9, lat: null, lng: null }), places[0]]).map((p) => p.id)).toEqual([1]);
  });
});

describe("stepId", () => {
  it("moves through the list and stops at the ends", () => {
    expect(stepId([5, 6, 7], 6, 1)).toBe(7);
    expect(stepId([5, 6, 7], 7, 1)).toBe(7);
    expect(stepId([5, 6, 7], 5, -1)).toBe(5);
    expect(stepId([5, 6, 7], null, 1)).toBe(5);
    expect(stepId([5, 6, 7], null, -1)).toBe(7);
    expect(stepId([], null, 1)).toBeNull();
  });
});
