"use client";

import type { Map as MapLibre } from "maplibre-gl";
import { useEffect, useRef, useState } from "react";
import { startDrawing, type DrawnArea } from "./draw-circle";
import { startShape, type ShapeControl } from "./draw-shape";
import { circleRing, type LatLng } from "./geo";

/** How an area is drawn: press and drag a circle, or click a shape's corners. */
export type DrawTool = "circle" | "shape";
export type Ring = [number, number][];

const ringOf = (points: LatLng[]): Ring => points.map(({ lat, lng }) => [lng, lat]);

/**
 * The draw interaction for the tool picked, and the outline being drawn as a [lng, lat] ring. The
 * shape tool also reports its corners and takes Finish and Undo from buttons, for touch and keyboard.
 */
export function useDraw(
  map: MapLibre | null,
  tool: DrawTool | null,
  onDrawn: ((area: DrawnArea) => void) | undefined,
  onCancel: (() => void) | undefined,
) {
  const [preview, setPreview] = useState<{ ring: Ring; corners: number } | null>(null);
  const control = useRef<ShapeControl | null>(null);

  useEffect(() => {
    if (!map || !tool) return;
    const drawn = (area: DrawnArea) => onDrawn?.(area);
    const cancel = () => onCancel?.();
    if (tool === "circle") {
      const stop = startDrawing(map, {
        onPreview: (area) => setPreview(area && { ring: circleRing(area, area.radius_km), corners: 0 }),
        onDrawn: drawn,
        onCancel: cancel,
      });
      return () => {
        stop();
        setPreview(null);
      };
    }
    const shape = startShape(map, {
      onPreview: (corners, pointer) =>
        setPreview(
          corners.length
            ? { ring: ringOf(pointer ? [...corners, pointer] : corners), corners: corners.length }
            : null,
        ),
      onDrawn: drawn,
      onCancel: cancel,
    });
    control.current = shape;
    return () => {
      shape.stop();
      control.current = null;
      setPreview(null);
    };
  }, [map, tool, onDrawn, onCancel]);

  return {
    preview,
    finish: () => control.current?.finish(),
    undo: () => control.current?.undo(),
  };
}
