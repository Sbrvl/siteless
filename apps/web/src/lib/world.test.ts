import { describe, expect, it } from "vitest";
import { LAND_PATH } from "./world-land";
import { projectWorld, WORLD_H, WORLD_W } from "./world";

describe("projectWorld", () => {
  it("puts the prime meridian in the middle and the crop lines on the frame", () => {
    expect(projectWorld(0, 0)[0]).toBeCloseTo(WORLD_W / 2);
    expect(projectWorld(0, 84)[1]).toBeCloseTo(0);
    expect(projectWorld(0, -58)[1]).toBeCloseTo(WORLD_H);
  });

  it("matches the pre-projected coastlines, which start with the same formula", () => {
    // Lisbon sits on the Atlantic coast: the land path passes within a few units of it.
    const [x, y] = projectWorld(-9.14, 38.72);
    const points = [...LAND_PATH.matchAll(/(-?[\d.]+),(-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
    const nearest = Math.min(...points.map(([px, py]) => Math.hypot(px - x, py - y)));
    expect(nearest).toBeLessThan(4);
  });
});
