import type { ExpressionSpecification } from "maplibre-gl";
import type { LayerProps } from "react-map-gl/maplibre";
import { iconId } from "./icons";
import { PALETTE, type MapTheme } from "./palette";

export const PLACES = "places";
/** Below this zoom has-site dots stay hidden unless "Show all places" is on (spec: Map, Pins). */
export const SITE_DOTS_ZOOM = 13;
export const LABELS_ZOOM = 12;
/** Clusters break up at this zoom, so names (from LABELS_ZOOM) always label single pins. */
export const CLUSTER_MAX_ZOOM = 11;

export const LAYER = {
  density: "places-density",
  clusters: "places-clusters",
  sites: "places-sites",
  siteFocus: "places-site-focus",
  leadFocus: "places-lead-focus",
  pins: "places-pins",
  badges: "places-badges",
  labels: "places-labels",
  selected: "places-selected",
  selectedBadge: "places-selected-badge",
} as const;

/** The layers the pointer can hover and click. */
export const INTERACTIVE = [LAYER.selected, LAYER.pins, LAYER.sites, LAYER.clusters];

export type PlaceLayerOptions = { showAll: boolean; density: boolean; selectedId: number | null };

const cluster: ExpressionSpecification = ["has", "point_count"];
const single: ExpressionSpecification = ["!", cluster];
const isLead: ExpressionSpecification = ["==", ["get", "lead"], 1];
const state = (key: string): ExpressionSpecification => ["boolean", ["feature-state", key], false];
const FONT = ["Noto Sans Regular"];
const BOLD = ["Noto Sans Bold"];

const rgba = (hex: string, alpha: number) => {
  const n = Number.parseInt(hex.slice(1), 16);
  return `rgba(${n >> 16}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
};

function densityLayer(theme: MapTheme, on: boolean): LayerProps {
  const red = PALETTE[theme].lead;
  return {
    id: LAYER.density,
    type: "heatmap",
    layout: { visibility: on ? "visible" : "none" },
    paint: {
      // A cluster weighs as many leads as it holds; a place with a website weighs nothing.
      "heatmap-weight": ["case", cluster, ["get", "leads"], ["get", "lead"]],
      "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 4, 18, 9, 28, 14, 60],
      "heatmap-opacity": 0.75,
      "heatmap-color": [
        "interpolate",
        ["linear"],
        ["heatmap-density"],
        0,
        "rgba(0, 0, 0, 0)",
        0.2,
        rgba(red, 0.15),
        0.5,
        rgba(red, 0.35),
        0.8,
        rgba(red, 0.55),
        1,
        rgba(red, 0.75),
      ],
    },
  };
}

function clusterLayer(theme: MapTheme, showAll: boolean): LayerProps {
  const hasLeads: ExpressionSpecification = [">", ["get", "leads"], 0];
  return {
    id: LAYER.clusters,
    type: "symbol",
    filter: showAll ? cluster : ["all", cluster, hasLeads],
    layout: {
      "icon-image": [
        "case",
        hasLeads,
        iconId({ kind: "cluster", leads: true, theme }),
        iconId({ kind: "cluster", leads: false, theme }),
      ],
      "icon-allow-overlap": true,
      "text-allow-overlap": true,
      // With has-site places hidden, a bubble counts the leads in it, not every place.
      "text-field": showAll ? ["get", "point_count_abbreviated"] : ["to-string", ["get", "leads"]],
      "text-font": BOLD,
      "text-size": 12,
    },
    paint: { "text-color": PALETTE[theme].ink },
  };
}

function focusLayers(theme: MapTheme): LayerProps[] {
  const opacity: ExpressionSpecification = ["case", state("selected"), 0.22, state("hover"), 0.14, 0];
  const paint = { "circle-color": PALETTE[theme].ink, "circle-opacity": opacity, "circle-blur": 0.15 };
  return [
    {
      id: LAYER.siteFocus,
      type: "circle",
      filter: ["all", single, ["!", isLead]],
      paint: { ...paint, "circle-radius": 10 },
    },
    {
      id: LAYER.leadFocus,
      type: "circle",
      filter: ["all", single, isLead],
      // Centred on the pin's head, which sits about 24 px above the point.
      paint: { ...paint, "circle-radius": 18, "circle-translate": [0, -24] },
    },
  ];
}

const labelText = (theme: MapTheme) => ({
  "text-color": PALETTE[theme].ink,
  "text-halo-color": PALETTE[theme].halo,
  "text-halo-width": 1.5,
});

function pinLayers(theme: MapTheme, showAll: boolean): LayerProps[] {
  return [
    {
      id: LAYER.sites,
      type: "symbol",
      minzoom: showAll ? 0 : SITE_DOTS_ZOOM,
      filter: ["all", single, ["!", isLead]],
      layout: { "icon-image": ["get", "icon"], "icon-allow-overlap": true },
      paint: { "icon-opacity": ["coalesce", ["feature-state", "appear"], 1] },
    },
    ...focusLayers(theme),
    {
      id: LAYER.pins,
      type: "symbol",
      filter: ["all", single, isLead],
      layout: {
        "icon-image": ["get", "icon"],
        "icon-anchor": "bottom",
        "icon-allow-overlap": true,
        // Higher scores draw on top where pins overlap.
        "symbol-sort-key": ["get", "score"],
      },
      paint: { "icon-opacity": ["coalesce", ["feature-state", "appear"], 1] },
    },
    {
      id: LAYER.labels,
      type: "symbol",
      minzoom: LABELS_ZOOM,
      filter: ["all", single, isLead],
      layout: {
        "text-field": ["get", "name"],
        "text-font": FONT,
        "text-size": 12,
        "text-anchor": "left",
        "text-offset": [1.2, -2],
        "text-max-width": 10,
        "symbol-sort-key": ["-", 0, ["get", "score"]],
      },
      paint: labelText(theme),
    },
  ];
}

const hasBadge: ExpressionSpecification = ["!=", ["get", "badge"], null];

/**
 * Stage dots on the pin's top-right shoulder. They never take part in collisions, so a badged pin
 * keeps its name, and they do not depend on the selection, so moving it does not relayout them.
 */
function badgeLayer(): LayerProps {
  return {
    id: LAYER.badges,
    type: "symbol",
    filter: ["all", single, isLead, hasBadge],
    layout: {
      "icon-image": ["get", "badge"],
      "icon-offset": [11, -33],
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
      "symbol-sort-key": ["get", "score"],
    },
    paint: { "icon-opacity": ["coalesce", ["feature-state", "appear"], 1] },
  };
}

/** The selected pin's dot, on its 1.3 times larger shoulder; only this small layer follows j and k. */
function selectedBadgeLayer(selectedId: number | null): LayerProps {
  return {
    id: LAYER.selectedBadge,
    type: "symbol",
    filter: ["all", single, isLead, hasBadge, ["==", ["get", "id"], selectedId ?? -1]],
    layout: {
      "icon-image": ["get", "badge"],
      "icon-offset": [14, -43],
      "icon-allow-overlap": true,
      "icon-ignore-placement": true,
    },
  };
}

function selectedLayer(theme: MapTheme, selectedId: number | null): LayerProps {
  return {
    id: LAYER.selected,
    type: "symbol",
    filter: ["all", single, ["==", ["get", "id"], selectedId ?? -1]],
    layout: {
      "icon-image": ["get", "icon"],
      "icon-size": 1.3,
      "icon-anchor": ["case", isLead, "bottom", "center"],
      "icon-allow-overlap": true,
      "text-field": ["get", "name"],
      "text-font": BOLD,
      "text-size": 13,
      "text-anchor": "left",
      "text-offset": ["case", isLead, ["literal", [1.4, -2.4]], ["literal", [0.9, 0]]],
      "text-allow-overlap": true,
    },
    paint: labelText(theme),
  };
}

/**
 * Every layer over the places source, bottom to top: density, clusters, has-site dots, hover and
 * selection halos (feature-state), lead pins, names, stage dots, then the selected place and its dot.
 */
export function placeLayers(theme: MapTheme, options: PlaceLayerOptions): LayerProps[] {
  return [
    densityLayer(theme, options.density),
    clusterLayer(theme, options.showAll),
    ...pinLayers(theme, options.showAll),
    badgeLayer(),
    selectedLayer(theme, options.selectedId),
    selectedBadgeLayer(options.selectedId),
  ];
}

/** The plan's areas: a faint fill, a dashed outline and the label at the centre. */
export function areaLayers(theme: MapTheme): { shapes: LayerProps[]; labels: LayerProps } {
  const ink = PALETTE[theme].ink;
  return {
    shapes: [
      { id: "areas-fill", type: "fill", paint: { "fill-color": ink, "fill-opacity": 0.05 } },
      {
        id: "areas-line",
        type: "line",
        paint: { "line-color": ink, "line-width": 1.2, "line-dasharray": [2, 2] },
      },
    ],
    labels: {
      id: "areas-label",
      type: "symbol",
      layout: { "text-field": ["get", "label"], "text-font": FONT, "text-size": 12 },
      paint: labelText(theme),
    },
  };
}

/** The circle being drawn: drawing is an action, so it is blue. */
export function drawLayers(theme: MapTheme): LayerProps[] {
  const blue = PALETTE[theme].action;
  return [
    { id: "draw-fill", type: "fill", paint: { "fill-color": blue, "fill-opacity": 0.08 } },
    { id: "draw-line", type: "line", paint: { "line-color": blue, "line-width": 2 } },
  ];
}
