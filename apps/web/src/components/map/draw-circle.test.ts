import { describe, expect, it, vi } from "vitest";
import { MAX_RADIUS_KM, startDrawing, type DrawableMap } from "./draw-circle";

type Listener = Parameters<DrawableMap["on"]>[1];

function fakeMap() {
  const listeners = new Map<string, Set<Listener>>();
  const map = {
    on: (type: string, listener: Listener) =>
      listeners.set(type, (listeners.get(type) ?? new Set()).add(listener)),
    off: (type: string, listener: Listener) => listeners.get(type)?.delete(listener),
    dragPan: { enable: vi.fn(), disable: vi.fn() },
    canvas: { style: { cursor: "" } },
    getCanvas: () => map.canvas,
    fire: (type: string, lat: number, lng: number) =>
      listeners
        .get(type)
        ?.forEach((listener) => listener({ lngLat: { lat, lng } as never, preventDefault: () => {} })),
    count: () => [...listeners.values()].reduce((sum, set) => sum + set.size, 0),
  };
  return map;
}

const handlers = () => ({ onPreview: vi.fn(), onDrawn: vi.fn(), onCancel: vi.fn() });

describe("startDrawing", () => {
  it("turns a press, a drag and a release into a circle around the press", () => {
    const map = fakeMap();
    const h = handlers();
    startDrawing(map, h);
    map.fire("mousedown", 45, -73);
    map.fire("mousemove", 45.05, -73);
    expect(h.onPreview).toHaveBeenLastCalledWith({ lat: 45, lng: -73, radius_km: 5.56 });
    map.fire("mouseup", 45.1, -73);
    expect(h.onDrawn).toHaveBeenCalledWith({ lat: 45, lng: -73, radius_km: 11.12 });
    expect(h.onPreview).toHaveBeenLastCalledWith(null);
  });

  it("works with touch", () => {
    const map = fakeMap();
    const h = handlers();
    startDrawing(map, h);
    map.fire("touchstart", 10, 10);
    map.fire("touchend", 10.01, 10);
    expect(h.onDrawn).toHaveBeenCalledWith({ lat: 10, lng: 10, radius_km: 1.11 });
  });

  it("ignores a tap, and caps the radius", () => {
    const map = fakeMap();
    const h = handlers();
    startDrawing(map, h);
    map.fire("mousedown", 45, -73);
    map.fire("mouseup", 45.0001, -73);
    expect(h.onDrawn).not.toHaveBeenCalled();
    map.fire("mousedown", 45, -73);
    map.fire("mouseup", 47, -73);
    expect(h.onDrawn).toHaveBeenCalledWith({ lat: 45, lng: -73, radius_km: MAX_RADIUS_KM });
  });

  it("does nothing on a move before the press", () => {
    const map = fakeMap();
    const h = handlers();
    startDrawing(map, h);
    map.fire("mousemove", 45, -73);
    map.fire("mouseup", 45, -73);
    expect(h.onPreview).not.toHaveBeenCalled();
    expect(h.onDrawn).not.toHaveBeenCalled();
  });

  it("cancels on Escape, mid-drag", () => {
    const map = fakeMap();
    const h = handlers();
    startDrawing(map, h);
    map.fire("mousedown", 45, -73);
    window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    expect(h.onCancel).toHaveBeenCalledOnce();
    expect(h.onPreview).toHaveBeenLastCalledWith(null);
    map.fire("mouseup", 46, -73);
    expect(h.onDrawn).not.toHaveBeenCalled();
  });

  it("stops panning and shows a crosshair while drawing, and restores both after", () => {
    const map = fakeMap();
    const stop = startDrawing(map, handlers());
    expect(map.dragPan.disable).toHaveBeenCalled();
    expect(map.canvas.style.cursor).toBe("crosshair");
    stop();
    expect(map.dragPan.enable).toHaveBeenCalled();
    expect(map.canvas.style.cursor).toBe("");
    expect(map.count()).toBe(0);
  });
});
