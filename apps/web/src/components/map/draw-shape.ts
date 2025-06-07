import type { MapMouseEvent } from "maplibre-gl";
import { isTextEntry, isTyping } from "@/lib/keyboard";
import { MAX_CORNERS } from "@/lib/shell-url";
import { showToast } from "@/lib/toast";
import type { DrawnArea } from "./draw-circle";
import { circleAround, type LatLng } from "./geo";

/** The part of a MapLibre map the shape tool touches, so tests can pass a fake. */
export type ShapeMap = {
  on(type: ShapeEvent, listener: (event: PointLike) => void): unknown;
  off(type: ShapeEvent, listener: (event: PointLike) => void): unknown;
  doubleClickZoom: { enable(): void; disable(): void };
  getCanvas(): { style: { cursor: string } };
  project(lngLat: LatLng): { x: number; y: number };
};
type ShapeEvent = "click" | "dblclick" | "mousemove";
type PointLike = Pick<MapMouseEvent, "lngLat" | "point" | "preventDefault">;

export type ShapeHandlers = {
  /** The corners placed so far and where the pointer is, for the outline being drawn. */
  onPreview: (corners: LatLng[], pointer: LatLng | null) => void;
  onDrawn: (area: DrawnArea) => void;
  onCancel: () => void;
};

export type ShapeControl = { finish(): void; undo(): void; stop(): void };

// A click this close to the first corner closes the shape; a click this close to the last is the
// first half of a double-click.
const SNAP_PX = 12;
const TOO_WIDE =
  "That shape is wider than one search (50 km from its middle). Undo corners or draw a smaller one.";

/**
 * Click (or tap) a corner at a time; click the first corner, double-click, press Enter or call
 * finish() to close it; the MAX_CORNERS-th corner closes it too. Backspace or undo() takes the last corner back; Escape cancels. The map
 * still pans between clicks. The drawn area is the circle around the shape, with the shape.
 */
export function startShape(map: ShapeMap, handlers: ShapeHandlers): ShapeControl {
  const corners: LatLng[] = [];
  const canvas = map.getCanvas();
  const near = (a: LatLng, b: LatLng) => {
    const [p, q] = [map.project(a), map.project(b)];
    return Math.hypot(p.x - q.x, p.y - q.y) < SNAP_PX;
  };
  const show = (pointer: LatLng | null = null) => handlers.onPreview([...corners], pointer);

  const finish = () => {
    if (corners.length < 3) return;
    const { capped, ...circle } = circleAround(corners);
    // One search reaches 50 km at most; a wider shape would be searched only in part.
    if (capped) return showToast({ message: TOO_WIDE });
    const shape = corners.splice(0);
    show();
    handlers.onDrawn({ ...circle, shape });
  };
  const undo = () => {
    corners.pop();
    show();
  };
  const click = ({ lngLat }: PointLike) => {
    const point = { lat: lngLat.lat, lng: lngLat.lng };
    if (corners.length >= 3 && near(point, corners[0])) return finish();
    if (corners.length > 0 && near(point, corners[corners.length - 1])) return;
    if (corners.length < MAX_CORNERS) {
      corners.push(point);
      show();
    }
    // A longer shape would not survive the URL, so the last corner allowed closes it.
    if (corners.length === MAX_CORNERS) finish();
  };
  const doubleClick = (event: PointLike) => {
    event.preventDefault();
    finish();
  };
  const move = ({ lngLat }: PointLike) => {
    if (corners.length) show({ lat: lngLat.lat, lng: lngLat.lng });
  };
  const key = (event: KeyboardEvent) => {
    if (event.key !== "Escape" && isTextEntry(event.target)) return;
    // Enter on a focused button or link (the hint's Cancel or Undo) is that control's own click.
    if (event.key === "Enter" && isTyping(event.target)) return;
    if (event.key === "Enter") finish();
    else if (event.key === "Backspace") undo();
    else if (event.key === "Escape") {
      corners.length = 0;
      show();
      handlers.onCancel();
    } else return;
    event.preventDefault();
  };
  const listeners: [ShapeEvent, (event: PointLike) => void][] = [
    ["click", click],
    ["dblclick", doubleClick],
    ["mousemove", move],
  ];

  map.doubleClickZoom.disable();
  canvas.style.cursor = "crosshair";
  for (const [type, listener] of listeners) map.on(type, listener);
  window.addEventListener("keydown", key);
  const stop = () => {
    for (const [type, listener] of listeners) map.off(type, listener);
    window.removeEventListener("keydown", key);
    map.doubleClickZoom.enable();
    canvas.style.cursor = "";
  };
  return { finish, undo, stop };
}
