import { describe, expect, it } from "vitest";
import { boundsOf, circleAround, circleRing, distanceKm, insideRing, metresPerPixel, scaleBar } from "./geo";

describe("distanceKm", () => {
  it("measures great-circle distance", () => {
    // One degree of latitude is about 111.2 km anywhere.
    expect(distanceKm({ lat: 45, lng: -73 }, { lat: 46, lng: -73 })).toBeCloseTo(111.19, 1);
    expect(distanceKm({ lat: 10, lng: 20 }, { lat: 10, lng: 20 })).toBe(0);
  });
});

describe("circleRing", () => {
  it("is a closed ring whose points sit the radius away from the centre", () => {
    const ring = circleRing({ lat: 45.5, lng: -73.6 }, 8);
    expect(ring).toHaveLength(65);
    expect(ring[0]).toEqual(ring[64]);
    for (const [lng, lat] of ring)
      expect(distanceKm({ lat: 45.5, lng: -73.6 }, { lat, lng })).toBeCloseTo(8, 0);
  });
});

describe("boundsOf", () => {
  it("frames every point", () => {
    expect(
      boundsOf([
        { lat: 45, lng: -74 },
        { lat: 46, lng: -73 },
      ]),
    ).toEqual([
      [-74, 45],
      [-73, 46],
    ]);
  });
  it("has no bounds without points", () => expect(boundsOf([])).toBeNull());
});

describe("metresPerPixel", () => {
  it("halves with every zoom level and shrinks towards the poles", () => {
    const equator = metresPerPixel(0, 10);
    expect(metresPerPixel(0, 11)).toBeCloseTo(equator / 2);
    expect(metresPerPixel(60, 10)).toBeCloseTo(equator / 2);
    // 512 px tiles: the whole equator fits in 512 px at zoom 0.
    expect(metresPerPixel(0, 0)).toBeCloseTo(40_075_016.686 / 512);
  });
});

describe("scaleBar", () => {
  it("rounds to a 1, 2 or 5 step that fits the width", () => {
    expect(scaleBar(10, 100)).toEqual({ label: "1 km", width: 100 });
    expect(scaleBar(25, 120)).toEqual({ label: "2 km", width: 80 });
    expect(scaleBar(37, 100)).toEqual({ label: "2 km", width: 54 });
    expect(scaleBar(1, 100)).toEqual({ label: "100 m", width: 100 });
  });
});

// A square around Laval, Quebec, about 11 km a side.
const SQUARE = [
  { lat: 45.5, lng: -73.8 },
  { lat: 45.5, lng: -73.66 },
  { lat: 45.6, lng: -73.66 },
  { lat: 45.6, lng: -73.8 },
];

describe("circleAround", () => {
  it("is centred on the shape and reaches its farthest corner", () => {
    const circle = circleAround(SQUARE);
    expect(circle.lat).toBeCloseTo(45.55, 5);
    expect(circle.lng).toBeCloseTo(-73.73, 5);
    for (const corner of SQUARE) expect(distanceKm(circle, corner)).toBeLessThanOrEqual(circle.radius_km);
    expect(circle.radius_km).toBeLessThan(8);
  });

  it("stays within what an area plan accepts (0.5 to 50 km)", () => {
    const tiny = circleAround([
      { lat: 45.5, lng: -73.6 },
      { lat: 45.5001, lng: -73.6 },
      { lat: 45.5, lng: -73.6001 },
    ]);
    expect(tiny.radius_km).toBe(0.5);
    const huge = circleAround([
      { lat: 40, lng: -80 },
      { lat: 40, lng: -70 },
      { lat: 45, lng: -75 },
    ]);
    expect(huge).toMatchObject({ radius_km: 50, capped: true });
    expect(tiny.capped).toBe(false);
  });
});

describe("insideRing", () => {
  it("tells points inside a shape from points outside it", () => {
    expect(insideRing({ lat: 45.55, lng: -73.7 }, SQUARE)).toBe(true);
    expect(insideRing({ lat: 45.65, lng: -73.7 }, SQUARE)).toBe(false);
    expect(insideRing({ lat: 45.55, lng: -73.9 }, SQUARE)).toBe(false);
  });

  it("handles a concave shape", () => {
    // An L: the notch at the top right is outside.
    const ell = [
      { lat: 0, lng: 0 },
      { lat: 0, lng: 2 },
      { lat: 1, lng: 2 },
      { lat: 1, lng: 1 },
      { lat: 2, lng: 1 },
      { lat: 2, lng: 0 },
    ];
    expect(insideRing({ lat: 0.5, lng: 1.5 }, ell)).toBe(true);
    expect(insideRing({ lat: 1.5, lng: 1.5 }, ell)).toBe(false);
  });
});
