import type { MapMouseEvent, MapTouchEvent } from "maplibre-gl";
import { distanceKm, type LatLng } from "./geo";

/** A drawn search area, in the shape the API's area search takes (D22), and the shape drawn, if not a circle. */
export type DrawnArea = { lat: number; lng: number; radius_km: number; shape?: LatLng[] };

/** The part of a MapLibre map the draw interaction touches, so tests can pass a fake. */
export type DrawableMap = {
  on(type: DrawEvent, listener: (event: PointerLike) => void): unknown;
  off(type: DrawEvent, listener: (event: PointerLike) => void): unknown;
  dragPan: { enable(): void; disable(): void };
  getCanvas(): { style: { cursor: string } };
};
type DrawEvent = "mousedown" | "mousemove" | "mouseup" | "touchstart" | "touchmove" | "touchend";
type PointerLike = Pick<MapMouseEvent | MapTouchEvent, "lngLat" | "preventDefault">;

export type DrawHandlers = {
  /** The circle so far while dragging, then null when the drag ends or is cancelled. */
  onPreview: (area: DrawnArea | null) => void;
  onDrawn: (area: DrawnArea) => void;
  onCancel: () => void;
};

// A tap is not an area; past 50 km a search stops being local.
export const MIN_RADIUS_KM = 0.2;
export const MAX_RADIUS_KM = 50;

const area = (center: LatLng, edge: LatLng): DrawnArea => ({
  lat: center.lat,
  lng: center.lng,
  radius_km: Math.min(MAX_RADIUS_KM, Math.round(distanceKm(center, edge) * 100) / 100),
});

/**
 * Press at the centre, drag to the edge, release: a circle. Panning is off while drawing; Escape
 * cancels. Returns a function that ends the interaction and restores the map.
 */
export function startDrawing(map: DrawableMap, handlers: DrawHandlers): () => void {
  let center: LatLng | null = null;
  const canvas = map.getCanvas();
  const down = (event: PointerLike) => {
    event.preventDefault();
    center = event.lngLat;
  };
  const move = (event: PointerLike) => {
    if (center) handlers.onPreview(area(center, event.lngLat));
  };
  const up = (event: PointerLike) => {
    if (!center) return;
    const drawn = area(center, event.lngLat);
    center = null;
    handlers.onPreview(null);
    if (drawn.radius_km >= MIN_RADIUS_KM) handlers.onDrawn(drawn);
  };
  const key = (event: KeyboardEvent) => {
    if (event.key !== "Escape") return;
    event.preventDefault();
    center = null;
    handlers.onPreview(null);
    handlers.onCancel();
  };
  const listeners: [DrawEvent, (event: PointerLike) => void][] = [
    ["mousedown", down],
    ["touchstart", down],
    ["mousemove", move],
    ["touchmove", move],
    ["mouseup", up],
    ["touchend", up],
  ];

  map.dragPan.disable();
  canvas.style.cursor = "crosshair";
  for (const [type, listener] of listeners) map.on(type, listener);
  window.addEventListener("keydown", key);
  return () => {
    for (const [type, listener] of listeners) map.off(type, listener);
    window.removeEventListener("keydown", key);
    map.dragPan.enable();
    canvas.style.cursor = "";
  };
}
