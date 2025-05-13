"use client";

import "maplibre-gl/dist/maplibre-gl.css";
import type { FeatureCollection, Point, Polygon } from "geojson";
import { setWorkerUrl, type GeoJSONSource, type Map as MapLibre } from "maplibre-gl";
import { useCallback, useEffect, useMemo, useState } from "react";
import Map, { Layer, Source, type MapLayerMouseEvent, type MapRef } from "react-map-gl/maplibre";
import { usePrefs } from "@/lib/prefs";
import { movedByUser, NARROW_MAP, sameBbox, USER_MOVE, type Inset } from "./camera";
import { startDrawing, type DrawnArea } from "./draw-circle";
import { provideIcons } from "./draw-icons";
import { circleRing } from "./geo";
import { HoverCard } from "./hover-card";
import { areaLayers, CLUSTER_MAX_ZOOM, drawLayers, INTERACTIVE, placeLayers, PLACES } from "./layers";
import { LayersMenu } from "./layers-menu";
import { MapControls } from "./map-controls";
import { MapLegend } from "./map-legend";
import { placesGeoJson, type MapPlace } from "./places";
import { useBasemapStyle } from "./use-basemap";
import { useFit, type Fit, type PlanArea } from "./use-fit";
import { useAppear, useFeatureFlag } from "./use-place-state";

// MapLibre looks for its worker next to its own bundled file, which the bundler does not keep;
// this reference makes the bundler emit the worker as a static asset.
setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);

const WORLD = { longitude: 0, latitude: 30, zoom: 1.5 };
const NO_AREAS: PlanArea[] = [];

export type { DrawnArea, Fit, MapPlace, PlanArea };
export type Bbox = [west: number, south: number, east: number, north: number];

export type LeadMapProps = {
  places: readonly MapPlace[];
  selectedId: number | null;
  hoveredId: number | null;
  onSelect: (id: number) => void;
  onHover: (id: number | null) => void;
  /** Every move that settles; `byUser` is false for the camera's own moves (fit, reveal). */
  onMoveEnd?: (bbox: Bbox, byUser: boolean) => void;
  /** Where the camera starts, e.g. a viewport restored from the URL; the world otherwise. */
  initialBounds?: Bbox;
  /** The view the URL asks for: when it changes to one not on screen (Back, Forward), the camera jumps there. */
  bounds?: Bbox | null;
  /** What the camera frames on its own; it stops once the user moves the map. */
  fit: Fit;
  /** The search being framed; a new one frames again even after the user moved the map. */
  fitKey: string;
  /** Whether the places have website places to show ("Show all places"); the explorer lists leads only. */
  allPlaces?: boolean;
  /** The selected place's card is open: keep its pin in view. */
  revealSelected?: boolean;
  /** The part of the map a panel or sheet covers. */
  inset: Inset;
  /** A press-and-drag draws a search circle; Escape cancels. */
  drawing?: boolean;
  onDrawn?: (area: DrawnArea) => void;
  onDrawCancel?: () => void;
  planAreas?: readonly PlanArea[];
};

/**
 * On a narrow map the open credit pill sits over the map just above the sheet and can hide a pin. It
 * shows at first, as OpenStreetMap asks, then folds into its ⓘ button (the credit stays one tap away).
 */
function collapseCredit(container: HTMLElement) {
  if (container.clientWidth > NARROW_MAP) return;
  setTimeout(
    () => container.querySelector(".maplibregl-ctrl-attrib")?.classList.remove("maplibregl-compact-show"),
    4000,
  );
}

function areasGeoJson(areas: readonly PlanArea[]) {
  const shapes: FeatureCollection<Polygon> = {
    type: "FeatureCollection",
    features: areas.map((area) => ({
      type: "Feature",
      properties: {},
      geometry: { type: "Polygon", coordinates: [circleRing(area, area.radius_km)] },
    })),
  };
  const labels: FeatureCollection<Point> = {
    type: "FeatureCollection",
    features: areas.map((area) => ({
      type: "Feature",
      properties: { label: area.label },
      geometry: { type: "Point", coordinates: [area.lng, area.lat] },
    })),
  };
  return { shapes, labels };
}

/**
 * The one map every screen uses (D21): places as GL layers over one clustered GeoJSON source, pins
 * drawn to canvas once, hover and selection in feature-state, a calm restyled basemap (D19), plan
 * areas, a draw-a-circle mode, and the map chrome (layers, controls, legend, hover card).
 */
export default function LeadMap(props: LeadMapProps) {
  const { places, selectedId, hoveredId, onSelect, onHover, planAreas = NO_AREAS, drawing = false } = props;
  const prefs = usePrefs();
  const { theme, style } = useBasemapStyle(prefs.basemap);
  const [map, setMap] = useState<MapLibre | null>(null);
  // Stable, so the image resolver is set once when the map is created, before its style loads.
  const iconsRef = useCallback((ref: MapRef | null) => (ref ? provideIcons(ref.getMap()) : undefined), []);
  const [preview, setPreview] = useState<DrawnArea | null>(null);

  const data = useMemo(() => placesGeoJson(places, theme), [places, theme]);
  const areas = useMemo(
    () => areasGeoJson(preview ? [{ ...preview, label: "" }] : planAreas),
    [planAreas, preview],
  );
  const showAll = prefs.showAll && (props.allPlaces ?? true);
  const layers = placeLayers(theme, { showAll, density: prefs.density, selectedId });
  const areaStyle = areaLayers(theme);

  useFeatureFlag(map, "hover", hoveredId, style.data);
  useFeatureFlag(map, "selected", selectedId, style.data);
  useAppear(map, places);
  useFit(map, {
    fit: props.fit,
    places,
    areas: planAreas,
    selectedId,
    reveal: props.revealSelected ?? false,
    inset: props.inset,
    fitKey: props.fitKey,
  });
  const { bounds } = props;
  const boundsKey = bounds?.join(",");
  useEffect(() => {
    if (!map || !bounds) return;
    if (!sameBbox(map.getBounds().toArray().flat(), bounds)) map.fitBounds(bounds, { duration: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the bbox is compared by value through boundsKey
  }, [map, boundsKey]);
  const { onDrawn, onDrawCancel } = props;
  useEffect(() => {
    if (!map || !drawing) return;
    return startDrawing(map, {
      onPreview: setPreview,
      onDrawn: (area) => onDrawn?.(area),
      onCancel: () => onDrawCancel?.(),
    });
  }, [map, drawing, onDrawn, onDrawCancel]);

  const idAt = (event: MapLayerMouseEvent) => {
    const feature = event.features?.[0];
    return feature && !feature.properties?.cluster ? (feature.properties?.id as number) : undefined;
  };
  const onClick = (event: MapLayerMouseEvent) => {
    const feature = event.features?.[0];
    if (!feature || !map) return;
    if (!feature.properties?.cluster) return onSelect(feature.properties?.id as number);
    // A cluster opens up: zoom in until it splits.
    const source = map.getSource<GeoJSONSource>(PLACES);
    void source
      ?.getClusterExpansionZoom(feature.properties.cluster_id as number)
      .then((zoom) =>
        map.easeTo({ center: (feature.geometry as Point).coordinates as [number, number], zoom }, USER_MOVE),
      );
  };
  const hovered = hoveredId === null ? undefined : places.find((place) => place.id === hoveredId);

  if (style.isError) {
    return (
      <div className="map-failed" role="alert">
        <p>{style.error.message} The tiles come from OpenFreeMap; check the connection.</p>
        <button type="button" className="btn btn-sm" onClick={() => style.refetch()}>
          Try again
        </button>
      </div>
    );
  }
  if (!style.data) return <div className="map-loading" role="status" aria-label="Loading the map" />;

  return (
    <Map
      ref={iconsRef}
      initialViewState={props.initialBounds ? { bounds: props.initialBounds } : WORLD}
      mapStyle={style.data}
      onLoad={(event) => {
        setMap(event.target);
        collapseCredit(event.target.getContainer());
      }}
      interactiveLayerIds={drawing ? [] : INTERACTIVE}
      cursor={drawing ? "crosshair" : hovered ? "pointer" : "grab"}
      onMouseMove={(event) => {
        const id = idAt(event);
        if (id !== hoveredId) onHover(id ?? null);
      }}
      onMouseLeave={() => hoveredId !== null && onHover(null)}
      onClick={onClick}
      onMoveEnd={(event) =>
        props.onMoveEnd?.(event.target.getBounds().toArray().flat() as Bbox, movedByUser(event))
      }
      attributionControl={{ compact: true }}
      style={{ width: "100%", height: "100%" }}
    >
      <Source id="areas" type="geojson" data={areas.shapes}>
        {(preview ? drawLayers(theme) : areaStyle.shapes).map((layer) => (
          <Layer key={layer.id} {...layer} />
        ))}
      </Source>
      <Source id="area-labels" type="geojson" data={areas.labels}>
        <Layer {...areaStyle.labels} />
      </Source>
      <Source
        id={PLACES}
        type="geojson"
        data={data}
        cluster
        clusterMaxZoom={CLUSTER_MAX_ZOOM}
        clusterRadius={44}
        clusterProperties={{ leads: ["+", ["get", "lead"]] }}
        promoteId="id"
      >
        {layers.map((layer) => (
          <Layer key={layer.id} {...layer} />
        ))}
      </Source>
      {hovered && !drawing && <HoverCard place={hovered} />}
      {drawing && (
        <p className="map-hint" role="status">
          Press at the centre and drag outwards to draw the area. Esc cancels.
        </p>
      )}
      <LayersMenu basemapOnly={places.length === 0} allPlaces={props.allPlaces ?? true} />
      <div className="map-corner">
        <MapLegend
          pins={places.length > 0}
          areas={planAreas.length > 0}
          showAll={showAll}
          density={prefs.density}
        />
        <MapControls theme={theme} />
      </div>
    </Map>
  );
}
