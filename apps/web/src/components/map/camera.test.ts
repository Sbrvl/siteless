import { describe, expect, it } from "vitest";
import { cameraMove, isInView, movedByUser, paddingFor, roundBbox, sameBbox, USER_MOVE } from "./camera";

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
  const padding = paddingFor({ top: 72, left: 408, bottom: 0 }, 1032);
  it("treats the part under the panel as hidden", () => {
    expect(isInView({ x: 300, y: 400 }, size, padding)).toBe(false);
    expect(isInView({ x: 700, y: 400 }, size, padding)).toBe(true);
    expect(isInView({ x: 700, y: 790 }, size, padding)).toBe(false);
  });
});

describe("paddingFor", () => {
  it("keeps pins clear of the legend and controls column on a wide map", () =>
    expect(paddingFor({ top: 72, left: 408, bottom: 0 }, 1032)).toEqual({
      top: 112,
      right: 140,
      left: 456,
      bottom: 72,
    }));
  it("keeps pins below the phone's search card, workspace switch and Layers row, and above the sheet", () =>
    expect(paddingFor({ top: 180, left: 0, bottom: 400 }, 390)).toEqual({
      top: 220,
      right: 64,
      left: 48,
      bottom: 472,
    }));
});

describe("roundBbox", () => {
  it("keeps five decimals", () =>
    expect(roundBbox([-73.123456789, 45.987654321, -73.1, 46])).toEqual([-73.12346, 45.98765, -73.1, 46]));
});

describe("movedByUser", () => {
  it("counts drags and the camera calls made for a user (zoom buttons, clusters, Locate)", () => {
    expect(movedByUser({ originalEvent: new Event("mouseup") })).toBe(true);
    expect(movedByUser({ ...USER_MOVE })).toBe(true);
    expect(movedByUser({})).toBe(false);
  });
});

describe("sameBbox", () => {
  it("treats the URL's rounded bbox as the view it came from", () => {
    expect(sameBbox([-73.70001, 45.5, -73.5, 45.6], [-73.7, 45.50004, -73.5, 45.6])).toBe(true);
    expect(sameBbox([-73.7, 45.5, -73.5, 45.6], [-73.6, 45.5, -73.4, 45.6])).toBe(false);
  });
});
