import { describe, expect, it, vi } from "vitest";
import { MAX_CORNERS } from "@/lib/shell-url";
import { showToast } from "@/lib/toast";
import { startShape, type ShapeMap } from "./draw-shape";

vi.mock("@/lib/toast", () => ({ showToast: vi.fn() }));

type Listener = Parameters<ShapeMap["on"]>[1];

/** A map whose screen is lng and lat times 1000 px, so 12 px is 0.012 degrees. */
function fakeMap() {
  const listeners = new Map<string, Set<Listener>>();
  const map = {
    on: (type: string, listener: Listener) =>
      listeners.set(type, (listeners.get(type) ?? new Set()).add(listener)),
    off: (type: string, listener: Listener) => listeners.get(type)?.delete(listener),
    doubleClickZoom: { enable: vi.fn(), disable: vi.fn() },
    canvas: { style: { cursor: "" } },
    getCanvas: () => map.canvas,
    project: ({ lat, lng }: { lat: number; lng: number }) => ({ x: lng * 1000, y: lat * 1000 }),
    fire: (type: string, lat: number, lng: number) =>
      listeners.get(type)?.forEach((listener) =>
        listener({
          lngLat: { lat, lng } as never,
          point: { x: lng * 1000, y: lat * 1000 } as never,
          preventDefault: () => {},
        }),
      ),
    count: () => [...listeners.values()].reduce((sum, set) => sum + set.size, 0),
  };
  return map;
}

const handlers = () => ({ onPreview: vi.fn(), onDrawn: vi.fn(), onCancel: vi.fn() });
const key = (name: string) => window.dispatchEvent(new KeyboardEvent("keydown", { key: name }));

describe("startShape", () => {
  it("adds a corner per click and closes on the first corner", () => {
    const map = fakeMap();
    const h = handlers();
    startShape(map, h);
    map.fire("click", 45, -73);
    map.fire("click", 45, -72.9);
    map.fire("mousemove", 45.1, -72.95);
    expect(h.onPreview).toHaveBeenLastCalledWith(
      [
        { lat: 45, lng: -73 },
        { lat: 45, lng: -72.9 },
      ],
      { lat: 45.1, lng: -72.95 },
    );
    map.fire("click", 45.1, -72.95);
    map.fire("click", 45.005, -73.005);
    const [drawn] = h.onDrawn.mock.calls[0];
    expect(drawn.shape).toEqual([
      { lat: 45, lng: -73 },
      { lat: 45, lng: -72.9 },
      { lat: 45.1, lng: -72.95 },
    ]);
    expect(drawn.radius_km).toBeGreaterThan(4);
    expect(h.onPreview).toHaveBeenLastCalledWith([], null);
  });

  it("finishes on a double-click or Enter, and only with three corners", () => {
    const map = fakeMap();
    const h = handlers();
    const shape = startShape(map, h);
    map.fire("click", 45, -73);
    map.fire("click", 45, -72.9);
    key("Enter");
    shape.finish();
    expect(h.onDrawn).not.toHaveBeenCalled();
    map.fire("click", 45.1, -72.95);
    // A double-click sends a click first; it must not add a corner on top of the last one.
    map.fire("click", 45.1, -72.95);
    map.fire("dblclick", 45.1, -72.95);
    expect(h.onDrawn.mock.calls[0][0].shape).toHaveLength(3);
  });

  it("closes the shape at the most corners a URL can carry", () => {
    const map = fakeMap();
    const h = handlers();
    startShape(map, h);
    for (let i = 0; i < MAX_CORNERS; i++) {
      const angle = (i / MAX_CORNERS) * 2 * Math.PI;
      map.fire("click", 45 + 0.2 * Math.sin(angle), -73 + 0.2 * Math.cos(angle));
    }
    expect(h.onDrawn).toHaveBeenCalledTimes(1);
    expect(h.onDrawn.mock.calls[0][0].shape).toHaveLength(MAX_CORNERS);
  });

  it("refuses a shape wider than one search, and keeps its corners", () => {
    const map = fakeMap();
    const h = handlers();
    startShape(map, h);
    map.fire("click", 45, -74);
    map.fire("click", 45, -72);
    map.fire("click", 46, -73);
    key("Enter");
    expect(h.onDrawn).not.toHaveBeenCalled();
    expect(showToast).toHaveBeenCalledWith({ message: expect.stringContaining("50 km") });
    expect(h.onPreview).toHaveBeenLastCalledWith(expect.arrayContaining([{ lat: 46, lng: -73 }]), null);
  });

  it("leaves Enter on a focused button to the button", () => {
    const map = fakeMap();
    const h = handlers();
    startShape(map, h);
    map.fire("click", 45, -73);
    map.fire("click", 45, -72.9);
    map.fire("click", 45.1, -72.95);
    const button = document.body.appendChild(document.createElement("button"));
    const event = new KeyboardEvent("keydown", { key: "Enter", bubbles: true, cancelable: true });
    button.dispatchEvent(event);
    button.remove();
    expect(h.onDrawn).not.toHaveBeenCalled();
    expect(event.defaultPrevented).toBe(false);
    key("Enter");
    expect(h.onDrawn).toHaveBeenCalled();
  });

  it("removes the last corner with Backspace and cancels with Escape", () => {
    const map = fakeMap();
    const h = handlers();
    const shape = startShape(map, h);
    map.fire("click", 45, -73);
    map.fire("click", 45, -72.9);
    key("Backspace");
    expect(h.onPreview).toHaveBeenLastCalledWith([{ lat: 45, lng: -73 }], null);
    shape.undo();
    expect(h.onPreview).toHaveBeenLastCalledWith([], null);
    key("Escape");
    expect(h.onCancel).toHaveBeenCalled();
  });

  it("restores the map when stopped", () => {
    const map = fakeMap();
    const shape = startShape(map, handlers());
    expect(map.doubleClickZoom.disable).toHaveBeenCalled();
    expect(map.canvas.style.cursor).toBe("crosshair");
    shape.stop();
    expect(map.count()).toBe(0);
    expect(map.doubleClickZoom.enable).toHaveBeenCalled();
    expect(map.canvas.style.cursor).toBe("");
  });
});
