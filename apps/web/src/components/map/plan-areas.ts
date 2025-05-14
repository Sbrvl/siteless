import type { FeatureCollection, Point, Polygon } from "geojson";
import { circleRing } from "./geo";
import type { Ring } from "./use-draw";
import type { PlanArea } from "./use-fit";

/** An area's outline: the shape drawn, closed, or else its circle. */
export const outline = (area: PlanArea): Ring =>
  area.shape
    ? [...area.shape, area.shape[0]].map(({ lat, lng }) => [lng, lat])
    : circleRing(area, area.radius_km);

/** The plan areas as outlines and centre labels; while drawing, only the outline being drawn. */
export function areasGeoJson(areas: readonly PlanArea[], preview: Ring | null) {
  const rings = preview ? [[...preview, preview[0]]] : areas.map(outline);
  const shapes: FeatureCollection<Polygon> = {
    type: "FeatureCollection",
    features: rings.map((ring) => ({
      type: "Feature",
      properties: {},
      geometry: { type: "Polygon", coordinates: [ring] },
    })),
  };
  const labels: FeatureCollection<Point> = {
    type: "FeatureCollection",
    features: (preview ? [] : areas).map((area) => ({
      type: "Feature",
      properties: { label: area.label },
      geometry: { type: "Point", coordinates: [area.lng, area.lat] },
    })),
  };
  return { shapes, labels };
}
