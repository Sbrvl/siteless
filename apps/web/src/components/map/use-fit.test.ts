import { renderHook } from "@testing-library/react";
import type { Map as MapLibre } from "maplibre-gl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { MapPlace } from "./places";
import { useFit } from "./use-fit";

const pin = (id: number, lat: number): MapPlace =>
  ({
    id,
    name: `Place ${id}`,
    lat,
    lng: -73.6,
    presence: "none",
    category: "plumber",
    stage: "new",
  }) as MapPlace;

function fakeMap() {
  const handlers: Record<string, (event: object) => void> = {};
  const map = {
    on: (name: string, handler: (event: object) => void) => (handlers[name] = handler),
    off: () => {},
    getContainer: () => ({ clientWidth: 1200, clientHeight: 800 }),
    fitBounds: vi.fn(),
    easeTo: vi.fn(),
    getZoom: () => 11,
    project: () => ({ x: 600, y: 400 }),
  };
  return {
    map: map as unknown as MapLibre,
    fitBounds: map.fitBounds,
    drag: () => handlers.movestart({ originalEvent: {} }),
  };
}

beforeEach(() => vi.stubGlobal("matchMedia", () => ({ matches: true })));
afterEach(() => vi.unstubAllGlobals());

describe("useFit", () => {
  it("stops framing once the user moves the map, and starts again for a new search", () => {
    const { map, fitBounds, drag } = fakeMap();
    const inset = { top: 72, left: 408, bottom: 0 };
    const options = (places: MapPlace[], fitKey: string) =>
      ({ fit: "places", places, areas: [], selectedId: null, reveal: false, inset, fitKey }) as const;
    const { rerender } = renderHook((props: ReturnType<typeof options>) => useFit(map, props), {
      initialProps: options([pin(1, 45.5)], "run-a"),
    });
    expect(fitBounds).toHaveBeenCalledTimes(1);
    drag();
    rerender(options([pin(1, 45.5), pin(2, 45.6)], "run-a"));
    expect(fitBounds).toHaveBeenCalledTimes(1);
    rerender(options([pin(3, 46.8)], "run-b"));
    expect(fitBounds).toHaveBeenCalledTimes(2);
  });
});
