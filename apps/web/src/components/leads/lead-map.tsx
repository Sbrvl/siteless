"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import { useTheme } from "next-themes";
import { useEffect, useMemo, useRef } from "react";
import { setWorkerUrl, type ExpressionSpecification } from "maplibre-gl";
import Map, { Layer, Source, type MapLayerMouseEvent, type MapRef } from "react-map-gl/maplibre";
import type { Lead } from "@/lib/api/client";
import { leadBounds, leadsGeoJson } from "@/lib/leads";
import type { Hover } from "./lead-list";

// Muted OpenFreeMap basemaps, so the accent pins are the only saturated thing on the map.
const STYLES = {
  light: "https://tiles.openfreemap.org/styles/positron",
  dark: "https://tiles.openfreemap.org/styles/dark",
};
// MapLibre looks for its worker next to its own bundled file, which the bundler does not keep;
// this reference makes the bundler emit the worker as a static asset.
setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);

const WORLD = { longitude: 0, latitude: 30, zoom: 1.5 };

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const cssVar = (name: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim();

type LeadMapProps = {
  leads: Lead[];
  selectedId: number | null;
  onSelect: (id: number) => void;
  hover: Hover;
  onHover: (hover: Hover) => void;
};

/** Every lead as one GeoJSON circle layer; hovered and selected pins grow. */
export default function LeadMap({ leads, selectedId, onSelect, hover, onHover }: LeadMapProps) {
  const { resolvedTheme } = useTheme();
  const theme = resolvedTheme === "dark" ? "dark" : "light";
  const map = useRef<MapRef>(null);
  const userMoved = useRef(false);
  // Client-only component, so the theme's tokens can be read during render.
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the tokens change with the theme class
  const colors = useMemo(() => ({ pin: cssVar("--accent"), ring: cssVar("--surface") }), [theme]);
  const data = useMemo(() => leadsGeoJson(leads), [leads]);

  // Follow the leads as they arrive, until the user takes over the camera.
  const follow = (animate: boolean) => {
    const bounds = leadBounds(leads);
    if (!bounds || userMoved.current) return;
    const duration = animate && !reducedMotion() ? 400 : 0;
    map.current?.fitBounds(bounds, { padding: 56, maxZoom: 13, duration });
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps -- follow reads the latest leads
  useEffect(() => follow(true), [leads]);

  // A row selected in the list brings its pin into view if it is off-screen.
  useEffect(() => {
    const lead = leads.find((l) => l.id === selectedId);
    const instance = map.current;
    if (!lead || lead.lat === null || lead.lng === null || !instance) return;
    if (instance.getBounds().contains([lead.lng, lead.lat])) return;
    instance.easeTo({ center: [lead.lng, lead.lat], duration: reducedMotion() ? 0 : 400 });
  }, [selectedId, leads]);

  const idAt = (event: MapLayerMouseEvent) => event.features?.[0]?.properties?.id as number | undefined;
  const active = (id: number | null | undefined): ExpressionSpecification => ["==", ["get", "id"], id ?? -1];

  return (
    <Map
      ref={map}
      initialViewState={WORLD}
      mapStyle={STYLES[theme]}
      interactiveLayerIds={["leads"]}
      cursor={hover?.from === "map" ? "pointer" : "grab"}
      onLoad={() => follow(false)}
      onMoveStart={(event) => {
        if ("originalEvent" in event && event.originalEvent) userMoved.current = true;
      }}
      onMouseMove={(event) => {
        const id = idAt(event);
        if (id !== undefined && id !== hover?.id) onHover({ id, from: "map" });
        if (id === undefined && hover?.from === "map") onHover(null);
      }}
      onMouseLeave={() => hover?.from === "map" && onHover(null)}
      onClick={(event) => {
        const id = idAt(event);
        if (id !== undefined) onSelect(id);
      }}
      attributionControl={{ compact: true }}
      style={{ width: "100%", height: "100%" }}
    >
      <Source id="leads" type="geojson" data={data}>
        <Layer
          id="leads"
          type="circle"
          paint={{
            "circle-color": colors.pin,
            "circle-stroke-color": colors.ring,
            "circle-stroke-width": 1.5,
            "circle-radius": ["case", active(selectedId), 9, active(hover?.id), 7.5, 5.5],
            "circle-opacity": ["case", active(selectedId), 1, active(hover?.id), 1, 0.85],
          }}
        />
      </Source>
    </Map>
  );
}
