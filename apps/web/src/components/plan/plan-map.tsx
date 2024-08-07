"use client";

import type { FeatureCollection, Point, Polygon } from "geojson";
import { useTheme } from "next-themes";
import { useMemo } from "react";
import { BASEMAPS, cssVar } from "@/components/map/basemap";
import Map, { Layer, Source } from "react-map-gl/maplibre";

export type Area = { name: string; lat: number; lng: number; radiusKm: number; queries: number };

/** A circle of `km` around a point, as a 64-sided polygon (close enough at city scale). */
export function circle(lat: number, lng: number, km: number): [number, number][] {
  const dLat = km / 110.574;
  const dLng = km / (111.32 * Math.cos((lat * Math.PI) / 180));
  return Array.from({ length: 65 }, (_, i) => {
    const angle = (i / 64) * 2 * Math.PI;
    return [lng + dLng * Math.cos(angle), lat + dLat * Math.sin(angle)];
  });
}

/** The plan's cities as dashed search areas, labelled with the city and its query count. */
export default function PlanMap({
  areas,
  inset,
}: {
  areas: Area[];
  inset: { left: number; bottom: number };
}) {
  const { resolvedTheme } = useTheme();
  const theme = resolvedTheme === "dark" ? "dark" : "light";
  const colors = useMemo(
    () => ({ ink: cssVar("--ink"), fg2: cssVar("--text-2"), bg: cssVar("--bg") }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the tokens change with the theme class
    [theme],
  );

  const shapes = useMemo<FeatureCollection<Polygon>>(
    () => ({
      type: "FeatureCollection",
      features: areas.map((area) => ({
        type: "Feature",
        properties: {},
        geometry: { type: "Polygon", coordinates: [circle(area.lat, area.lng, area.radiusKm)] },
      })),
    }),
    [areas],
  );
  const labels = useMemo<FeatureCollection<Point>>(
    () => ({
      type: "FeatureCollection",
      features: areas.map((area) => ({
        type: "Feature",
        properties: { label: `${area.name}\n${area.queries} queries` },
        geometry: { type: "Point", coordinates: [area.lng, area.lat] },
      })),
    }),
    [areas],
  );
  const points = shapes.features.flatMap((feature) => feature.geometry.coordinates[0]);
  const lngs = points.map((p) => p[0]);
  const lats = points.map((p) => p[1]);
  const bounds: [[number, number], [number, number]] = [
    [Math.min(...lngs), Math.min(...lats)],
    [Math.max(...lngs), Math.max(...lats)],
  ];
  const padding = { top: 48, right: 48, left: inset.left + 32, bottom: inset.bottom + 32 };

  return (
    <Map
      initialViewState={{ bounds, fitBoundsOptions: { padding } }}
      mapStyle={BASEMAPS[theme]}
      attributionControl={{ compact: true }}
      style={{ width: "100%", height: "100%" }}
    >
      <Source id="areas" type="geojson" data={shapes}>
        <Layer id="area-fill" type="fill" paint={{ "fill-color": colors.ink, "fill-opacity": 0.06 }} />
        <Layer
          id="area-line"
          type="line"
          paint={{ "line-color": colors.ink, "line-width": 1, "line-dasharray": [2, 2] }}
        />
      </Source>
      <Source id="area-labels" type="geojson" data={labels}>
        <Layer
          id="area-label"
          type="symbol"
          layout={{ "text-field": ["get", "label"], "text-font": ["Noto Sans Regular"], "text-size": 12 }}
          paint={{ "text-color": colors.fg2, "text-halo-color": colors.bg, "text-halo-width": 1.5 }}
        />
      </Source>
    </Map>
  );
}
