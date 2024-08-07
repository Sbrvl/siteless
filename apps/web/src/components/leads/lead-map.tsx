"use client";

import type { ExpressionSpecification, PaddingOptions } from "maplibre-gl";
import { useTheme } from "next-themes";
import { useEffect, useMemo, useRef } from "react";
import Map, { Layer, Source, type MapLayerMouseEvent, type MapRef } from "react-map-gl/maplibre";
import { BASEMAPS, cssVar } from "@/components/map/basemap";
import type { Lead } from "@/lib/api/client";
import { cameraMove, leadBounds, leadsGeoJson } from "@/lib/leads";
import type { Hover } from "./results-list";

const WORLD = { longitude: 0, latitude: 30, zoom: 1.5 };
const LAYERS = ["pins-none", "pins-social", "pins-site"];

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

type LeadMapProps = {
  leads: Lead[];
  /** The ringed lead: the open one, or the keyboard cursor once its card is closed. */
  selectedId: number | null;
  /** A place card is open for selectedId. */
  cardOpen: boolean;
  onSelect: (id: number) => void;
  hover: Hover;
  onHover: (hover: Hover) => void;
  /** Leads that arrived in the last few seconds get a halo. */
  arrived: ReadonlySet<number>;
  /** The part of the map the pane or sheet covers, so pins are fitted into what is visible. */
  inset: Pick<PaddingOptions, "left" | "bottom">;
  zoomButtons: boolean;
};

/**
 * Pins by presence, never by colour alone: no website is a filled accent dot, social only an accent
 * ring, a site-owning lead a small grey dot. Hovered and selected pins get an ink ring.
 */
export default function LeadMap({
  leads,
  selectedId,
  cardOpen,
  onSelect,
  hover,
  onHover,
  arrived,
  inset,
  zoomButtons,
}: LeadMapProps) {
  const { resolvedTheme } = useTheme();
  const theme = resolvedTheme === "dark" ? "dark" : "light";
  const map = useRef<MapRef>(null);
  const userMoved = useRef(false);
  // Client-only component, so the theme's tokens can be read during render.
  const colors = useMemo(
    () => ({
      accent: cssVar("--accent"),
      bg: cssVar("--bg"),
      ink: cssVar("--ink"),
      site: cssVar("--text-3"),
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the tokens change with the theme class
    [theme],
  );
  const data = useMemo(() => leadsGeoJson(leads, arrived), [leads, arrived]);
  const padding = { top: 64, right: 56, left: (inset.left ?? 0) + 48, bottom: (inset.bottom ?? 0) + 40 };

  // Follow the leads as they arrive, until the user takes over the camera.
  const follow = (animate: boolean) => {
    const bounds = leadBounds(leads);
    if (!bounds || userMoved.current) return;
    const duration = animate && !reducedMotion() ? 400 : 0;
    // A tall sheet can cover most of the map: the run is fitted above at most 56 % of it.
    const height = map.current?.getContainer().clientHeight ?? 0;
    const fit = { ...padding, bottom: Math.min(padding.bottom, height * 0.56 + 40) };
    map.current?.fitBounds(bounds, { padding: fit, maxZoom: 13, duration });
  };
  // An open lead's pin is kept in the part of the map the pane or sheet leaves visible.
  const reveal = (animate: boolean) => {
    const lead = leads.find((l) => l.id === selectedId);
    const instance = map.current;
    if (!lead || lead.lat === null || lead.lng === null || !instance) return false;
    const point = instance.project([lead.lng, lead.lat]);
    const { clientWidth: width, clientHeight: height } = instance.getContainer();
    const visible =
      point.x > padding.left &&
      point.x < width - padding.right &&
      point.y > padding.top + 40 &&
      point.y < height - padding.bottom;
    // A lead opened before the map fitted the run, or while zoomed far out, is shown at street level.
    if (!visible || instance.getZoom() < 10) {
      instance.easeTo({
        center: [lead.lng, lead.lat],
        zoom: Math.max(instance.getZoom(), 12),
        padding,
        duration: animate && !reducedMotion() ? 400 : 0,
      });
    }
    return true;
  };
  const frame = (animate: boolean) => {
    if (!cardOpen || !reveal(animate)) follow(animate);
  };
  // Which leads are shown, so a status change (same leads, new array) does not move the camera.
  const shownIds = useMemo(() => leads.map((lead) => lead.id).join(","), [leads]);
  const last = useRef({ shownIds: "", left: inset.left, bottom: inset.bottom });
  useEffect(() => {
    const move = cameraMove({
      cardOpen,
      leadsChanged: shownIds !== last.current.shownIds,
      insetChanged: inset.left !== last.current.left || inset.bottom !== last.current.bottom,
      hasCursor: selectedId !== null,
    });
    last.current = { shownIds, left: inset.left, bottom: inset.bottom };
    if (move === "reveal" && !reveal(true)) follow(true);
    if (move === "follow") follow(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reveal and follow read the latest leads and inset
  }, [shownIds, inset.left, inset.bottom, selectedId, cardOpen]);

  const idAt = (event: MapLayerMouseEvent) => event.features?.[0]?.properties?.id as number | undefined;
  const ringed: ExpressionSpecification = [
    "in",
    ["get", "id"],
    ["literal", [selectedId ?? -1, hover?.id ?? -1]],
  ];
  const zoom = (by: number) =>
    map.current?.zoomTo(map.current.getZoom() + by, { duration: reducedMotion() ? 0 : 200 });

  return (
    <>
      <Map
        ref={map}
        initialViewState={WORLD}
        mapStyle={BASEMAPS[theme]}
        interactiveLayerIds={LAYERS}
        cursor={hover?.from === "map" ? "pointer" : "grab"}
        onLoad={() => frame(false)}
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
            id="halo"
            type="circle"
            filter={["==", ["get", "fresh"], true]}
            paint={{ "circle-color": colors.accent, "circle-opacity": 0.18, "circle-radius": 12 }}
          />
          <Layer
            id="pins-site"
            type="circle"
            filter={["==", ["get", "presence"], "has_site"]}
            paint={{ "circle-color": colors.site, "circle-radius": 3 }}
          />
          <Layer
            id="pins-social"
            type="circle"
            filter={["==", ["get", "presence"], "social_only"]}
            paint={{
              "circle-color": colors.bg,
              "circle-radius": 4.6,
              "circle-stroke-color": colors.accent,
              "circle-stroke-width": 2,
            }}
          />
          <Layer
            id="pins-none"
            type="circle"
            filter={["==", ["get", "presence"], "none"]}
            paint={{
              "circle-color": colors.accent,
              "circle-radius": 5.5,
              "circle-stroke-color": colors.bg,
              "circle-stroke-width": 1.5,
            }}
          />
          <Layer
            id="ring"
            type="circle"
            filter={ringed}
            paint={{
              "circle-color": "rgba(0,0,0,0)",
              "circle-radius": ["case", ["==", ["get", "id"], selectedId ?? -1], 10, 9],
              "circle-stroke-color": colors.ink,
              "circle-stroke-width": 2,
            }}
          />
        </Source>
      </Map>
      {zoomButtons && (
        <div className="map-ctrl">
          <button type="button" aria-label="Zoom in" onClick={() => zoom(1)}>
            +
          </button>
          <button type="button" aria-label="Zoom out" onClick={() => zoom(-1)}>
            −
          </button>
        </div>
      )}
    </>
  );
}
