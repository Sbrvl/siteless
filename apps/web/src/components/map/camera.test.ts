import { describe, expect, it } from "vitest";
import { cameraMove, isInView, paddingFor, roundBbox } from "./camera";

describe("cameraMove", () => {
  const still = { reveal: false, placesChanged: false, paddingChanged: false, hasSelection: false };
  it("keeps an open place in view", () => expect(cameraMove({ ...still, reveal: true })).toBe("reveal"));
  it("follows arrivals after a card was opened and closed", () =>
    expect(cameraMove({ ...still, hasSelection: true, placesChanged: true })).toBe("follow"));
  it("stays put when a card closes and the sheet shrinks", () => {
    expect(cameraMove({ ...still, hasSelection: true })).toBeNull();
    expect(cameraMove({ ...still, hasSelection: true, paddingChanged: true })).toBeNull();
  });
  it("refits when the sheet moves before any place was picked", () =>
    expect(cameraMove({ ...still, paddingChanged: true })).toBe("follow"));
});

describe("isInView", () => {
  const size = { width: 1000, height: 800 };
  const padding = paddingFor({ left: 408, bottom: 0 });
  it("treats the part under the panel as hidden", () => {
    expect(isInView({ x: 300, y: 400 }, size, padding)).toBe(false);
    expect(isInView({ x: 700, y: 400 }, size, padding)).toBe(true);
    expect(isInView({ x: 700, y: 790 }, size, padding)).toBe(false);
  });
});

describe("roundBbox", () => {
  it("keeps five decimals", () =>
    expect(roundBbox([-73.123456789, 45.987654321, -73.1, 46])).toEqual([-73.12346, 45.98765, -73.1, 46]));
});
