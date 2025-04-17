import { describe, expect, it } from "vitest";
import { outlinePath } from "./area-outline";

describe("outlinePath", () => {
  it("fits a shape in the box, north up", () => {
    const tall = [
      { lat: 0, lng: 0 },
      { lat: 0, lng: 1 },
      { lat: 2, lng: 0.5 },
    ];
    // The peak (north) is at the top, the base at the bottom, centred across.
    expect(outlinePath(tall)).toBe("M10.0 28.0L22.0 28.0L16.0 4.0Z");
  });
});
