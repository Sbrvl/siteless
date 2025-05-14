import { describe, expect, it } from "vitest";
import { areasGeoJson, outline } from "./plan-areas";

const circle = { lat: 45.5, lng: -73.6, radius_km: 5, label: "Laval" };
const shaped = {
  ...circle,
  shape: [
    { lat: 45.5, lng: -73.7 },
    { lat: 45.5, lng: -73.5 },
    { lat: 45.6, lng: -73.6 },
  ],
};

describe("plan areas on the map", () => {
  it("outlines a drawn shape as drawn, closed, and a circle as a circle", () => {
    expect(outline(shaped)).toEqual([
      [-73.7, 45.5],
      [-73.5, 45.5],
      [-73.6, 45.6],
      [-73.7, 45.5],
    ]);
    expect(outline(circle)).toHaveLength(65);
  });

  it("shows only the outline being drawn while drawing, without labels", () => {
    const drawing = areasGeoJson(
      [circle],
      [
        [0, 0],
        [1, 0],
        [1, 1],
      ],
    );
    expect(drawing.shapes.features).toHaveLength(1);
    expect(drawing.shapes.features[0].geometry.coordinates[0]).toHaveLength(4);
    expect(drawing.labels.features).toHaveLength(0);
    expect(areasGeoJson([circle], null).labels.features[0].properties).toEqual({ label: "Laval" });
  });
});
