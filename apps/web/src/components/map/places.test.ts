import { describe, expect, it } from "vitest";
import { newIds, placesGeoJson, type MapPlace } from "./places";

const place = (overrides: Partial<MapPlace> = {}): MapPlace => ({
  id: 1,
  name: "Plomberie Exemple",
  lat: 45.5,
  lng: -73.6,
  presence: "none",
  category: "plumber",
  stage: "new",
  score: 80,
  rating: 4.5,
  reviewCount: 12,
  ...overrides,
});

describe("placesGeoJson", () => {
  it("puts each place at [lng, lat] with its id on the feature, for feature-state", () => {
    const [feature] = placesGeoJson([place({ id: 7 })], "light").features;
    expect(feature.id).toBe(7);
    expect(feature.geometry.coordinates).toEqual([-73.6, 45.5]);
  });

  it("picks the pin image, badge and lead flag for each place", () => {
    const { features } = placesGeoJson(
      [
        place({ id: 1, presence: "none", stage: "contacted" }),
        place({ id: 2, presence: "social_only", category: "cafe" }),
        place({ id: 3, presence: "has_site", stage: "won" }),
      ],
      "dark",
    );
    expect(features.map((f) => f.properties)).toMatchObject([
      { icon: "sl:pin:none:plumber:dark", badge: "sl:badge:contacted:dark", lead: 1 },
      { icon: "sl:pin:social_only:cafe:dark", badge: null, lead: 1 },
      { icon: "sl:dot:dark", badge: "sl:badge:won:dark", lead: 0 },
    ]);
  });
});

describe("newIds", () => {
  it("lists only the places not seen before", () =>
    expect(newIds(new Set([1, 2]), [place({ id: 1 }), place({ id: 3 }), place({ id: 4 })])).toEqual([3, 4]));
});
