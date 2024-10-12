import type { LayerSpecification, StyleSpecification } from "maplibre-gl";
import { PALETTE, type BasemapPalette, type MapTheme } from "./palette";

type Props = Record<string, unknown>;
type Change = { paint?: Props; layout?: Props };
type Rule = { when: (layer: LayerSpecification) => boolean; change: (calm: BasemapPalette) => Change };

const sourceLayer = (layer: LayerSpecification) =>
  "source-layer" in layer ? (layer["source-layer"] ?? "") : "";
const is =
  (type: LayerSpecification["type"], ...sourceLayers: string[]) =>
  (layer: LayerSpecification) =>
    layer.type === type && (sourceLayers.length === 0 || sourceLayers.includes(sourceLayer(layer)));
const named = (pattern: RegExp) => (layer: LayerSpecification) => pattern.test(layer.id);
const both =
  (...tests: ((layer: LayerSpecification) => boolean)[]) =>
  (layer: LayerSpecification) =>
    tests.every((test) => test(layer));
const hasIcon = (layer: LayerSpecification) =>
  layer.type === "symbol" && layer.layout?.["icon-image"] !== undefined;

const GREEN = /park|wood|grass|forest|garden|wetland|meadow|nature|scrub/;
// Rails, ferries, piers and airport lines keep their own look: they are not roads.
const NOT_ROAD = /rail|transit|ferry|pier|aeroway|runway|taxiway|oneway|arrow/;
const roads = both(is("line", "transportation"), (layer) => !NOT_ROAD.test(layer.id));
const POI = new Set(["poi"]);

/**
 * OpenFreeMap's layer ids differ between styles (liberty says road_minor, dark says highway_minor),
 * so rules match on the OpenMapTiles source layer first and the id second. First match wins.
 */
const RULES: Rule[] = [
  { when: is("background"), change: (c) => ({ paint: { "background-color": c.background } }) },
  { when: is("raster"), change: (c) => ({ paint: { "raster-saturation": c.reliefSaturation } }) },
  { when: is("fill", "water"), change: (c) => ({ paint: { "fill-color": c.water } }) },
  { when: is("line", "waterway"), change: (c) => ({ paint: { "line-color": c.water } }) },
  { when: is("line", "park"), change: () => ({ paint: { "line-opacity": 0 } }) },
  {
    when: (layer) =>
      is("fill", "park")(layer) || both(is("fill", "landcover", "landuse"), named(GREEN))(layer),
    change: (c) => ({ paint: { "fill-color": c.green, "fill-opacity": c.greenOpacity } }),
  },
  { when: is("fill", "landuse"), change: (c) => ({ paint: { "fill-opacity": c.landuseOpacity } }) },
  {
    when: is("fill", "building"),
    change: (c) => ({ paint: { "fill-color": c.building, "fill-outline-color": c.buildingOutline } }),
  },
  {
    when: is("fill-extrusion", "building"),
    change: (c) => ({ paint: { "fill-extrusion-color": c.building, "fill-extrusion-opacity": 0.6 } }),
  },
  { when: both(roads, named(/path|pedestrian/)), change: (c) => ({ paint: { "line-color": c.path } }) },
  {
    when: both(roads, named(/motorway|trunk/), named(/casing/)),
    change: (c) => ({ paint: { "line-color": c.motorwayCasing } }),
  },
  { when: both(roads, named(/casing/)), change: (c) => ({ paint: { "line-color": c.casing } }) },
  { when: both(roads, named(/motorway|trunk/)), change: (c) => ({ paint: { "line-color": c.motorway } }) },
  { when: roads, change: (c) => ({ paint: { "line-color": c.road } }) },
  { when: is("line", "boundary"), change: (c) => ({ paint: { "line-color": c.boundary } }) },
  { when: (layer) => POI.has(sourceLayer(layer)), change: () => ({ layout: { visibility: "none" } }) },
  {
    when: both(is("symbol", "transportation_name"), (layer) => !hasIcon(layer)),
    change: (c) => ({ paint: { "text-color": c.roadLabel, "text-halo-color": c.background } }),
  },
  {
    when: is("symbol", "water_name", "waterway"),
    change: (c) => ({ paint: { "text-color": c.waterLabel, "text-halo-color": c.background } }),
  },
  {
    when: is("symbol", "place"),
    change: (c) => ({ paint: { "text-color": c.label, "text-halo-color": c.background } }),
  },
];

function apply(layer: LayerSpecification, change: Change): LayerSpecification {
  const next = { ...layer } as LayerSpecification & { paint?: Props; layout?: Props };
  if (change.paint) next.paint = { ...(layer.paint as Props | undefined), ...change.paint };
  if (change.layout) next.layout = { ...(layer.layout as Props | undefined), ...change.layout };
  return next;
}

/**
 * The OpenFreeMap style restyled into siteless's calm palette (D19): white roads with grey casings,
 * pale yellow motorways, soft green parks, soft blue water, faint buildings and landuse, POI icons
 * hidden. The dark palette is applied over the dark style. Pure: the given style is not changed.
 */
export function calmStyle(style: StyleSpecification, theme: MapTheme): StyleSpecification {
  const calm = PALETTE[theme].basemap;
  return {
    ...style,
    layers: style.layers.map((layer) => {
      const rule = RULES.find((candidate) => candidate.when(layer));
      return rule ? apply(layer, rule.change(calm)) : layer;
    }),
  };
}

/** The style with point-of-interest icons and labels hidden, and nothing else changed. */
export function withoutPoiIcons(style: StyleSpecification): StyleSpecification {
  return {
    ...style,
    layers: style.layers.map((layer) =>
      POI.has(sourceLayer(layer)) ? apply(layer, { layout: { visibility: "none" } }) : layer,
    ),
  };
}
