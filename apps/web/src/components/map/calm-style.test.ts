import type { LayerSpecification, StyleSpecification } from "maplibre-gl";
import { describe, expect, it } from "vitest";
import { calmStyle, withoutPoiIcons } from "./calm-style";
import { PALETTE } from "./palette";

// A trimmed OpenFreeMap-like style: liberty's layer ids, plus the dark style's highway_* names.
const layer = (spec: object) => spec as LayerSpecification;
const FIXTURE: StyleSpecification = {
  version: 8,
  sources: { openmaptiles: { type: "vector", url: "https://tiles.example/planet" } },
  glyphs: "https://tiles.example/fonts/{fontstack}/{range}.pbf",
  layers: [
    layer({ id: "background", type: "background", paint: { "background-color": "#f8f4f0" } }),
    layer({ id: "natural_earth", type: "raster", source: "ne2_shaded" }),
    layer({
      id: "park",
      type: "fill",
      source: "openmaptiles",
      "source-layer": "park",
      paint: { "fill-color": "#4c4" },
    }),
    layer({ id: "park_outline", type: "line", source: "openmaptiles", "source-layer": "park" }),
    layer({ id: "landuse_residential", type: "fill", source: "openmaptiles", "source-layer": "landuse" }),
    layer({ id: "landcover_wood", type: "fill", source: "openmaptiles", "source-layer": "landcover" }),
    layer({
      id: "landcover_sand",
      type: "fill",
      source: "openmaptiles",
      "source-layer": "landcover",
      paint: { "fill-color": "#ffe" },
    }),
    layer({ id: "water", type: "fill", source: "openmaptiles", "source-layer": "water" }),
    layer({ id: "waterway_river", type: "line", source: "openmaptiles", "source-layer": "waterway" }),
    layer({
      id: "road_minor_casing",
      type: "line",
      source: "openmaptiles",
      "source-layer": "transportation",
    }),
    layer({ id: "road_minor", type: "line", source: "openmaptiles", "source-layer": "transportation" }),
    layer({
      id: "road_motorway_casing",
      type: "line",
      source: "openmaptiles",
      "source-layer": "transportation",
    }),
    layer({ id: "road_motorway", type: "line", source: "openmaptiles", "source-layer": "transportation" }),
    layer({
      id: "highway_major_inner",
      type: "line",
      source: "openmaptiles",
      "source-layer": "transportation",
    }),
    layer({
      id: "road_path_pedestrian",
      type: "line",
      source: "openmaptiles",
      "source-layer": "transportation",
    }),
    layer({
      id: "road_major_rail",
      type: "line",
      source: "openmaptiles",
      "source-layer": "transportation",
      paint: { "line-color": "#bbb" },
    }),
    layer({ id: "building", type: "fill", source: "openmaptiles", "source-layer": "building" }),
    layer({ id: "building-3d", type: "fill-extrusion", source: "openmaptiles", "source-layer": "building" }),
    layer({ id: "boundary_2", type: "line", source: "openmaptiles", "source-layer": "boundary" }),
    layer({
      id: "poi_r1",
      type: "symbol",
      source: "openmaptiles",
      "source-layer": "poi",
      layout: { "icon-image": "{class}", "text-field": "{name}" },
    }),
    layer({
      id: "highway-name-minor",
      type: "symbol",
      source: "openmaptiles",
      "source-layer": "transportation_name",
      layout: { "text-field": "{name}" },
    }),
    layer({
      id: "highway-shield",
      type: "symbol",
      source: "openmaptiles",
      "source-layer": "transportation_name",
      layout: { "icon-image": "road_{ref_length}", "text-field": "{ref}" },
      paint: { "text-color": "#000" },
    }),
    layer({ id: "water_name", type: "symbol", source: "openmaptiles", "source-layer": "water_name" }),
    layer({ id: "label_city", type: "symbol", source: "openmaptiles", "source-layer": "place" }),
  ],
};

const find = (style: StyleSpecification, id: string) => {
  const found = style.layers.find((l) => l.id === id);
  if (!found) throw new Error(`no layer ${id}`);
  return found as LayerSpecification & { paint?: Record<string, unknown>; layout?: Record<string, unknown> };
};

describe("calmStyle", () => {
  const light = calmStyle(FIXTURE, "light");
  const calm = PALETTE.light.basemap;

  it("paints the ground, water and green areas in the calm palette", () => {
    expect(find(light, "background").paint?.["background-color"]).toBe(calm.background);
    expect(find(light, "water").paint?.["fill-color"]).toBe(calm.water);
    expect(find(light, "waterway_river").paint?.["line-color"]).toBe(calm.water);
    expect(find(light, "park").paint).toMatchObject({
      "fill-color": calm.green,
      "fill-opacity": calm.greenOpacity,
    });
    expect(find(light, "landcover_wood").paint?.["fill-color"]).toBe(calm.green);
  });

  it("turns roads white with grey casings and motorways pale yellow", () => {
    expect(find(light, "road_minor").paint?.["line-color"]).toBe(calm.road);
    expect(find(light, "road_minor_casing").paint?.["line-color"]).toBe(calm.casing);
    expect(find(light, "road_motorway").paint?.["line-color"]).toBe(calm.motorway);
    expect(find(light, "road_motorway_casing").paint?.["line-color"]).toBe(calm.motorwayCasing);
    expect(find(light, "highway_major_inner").paint?.["line-color"]).toBe(calm.road);
    expect(find(light, "road_path_pedestrian").paint?.["line-color"]).toBe(calm.path);
  });

  it("leaves rails, sand and road shields as the source style drew them", () => {
    expect(find(light, "road_major_rail").paint?.["line-color"]).toBe("#bbb");
    expect(find(light, "landcover_sand").paint?.["fill-color"]).toBe("#ffe");
    expect(find(light, "highway-shield").paint?.["text-color"]).toBe("#000");
  });

  it("fades landuse and buildings", () => {
    expect(find(light, "landuse_residential").paint?.["fill-opacity"]).toBe(calm.landuseOpacity);
    expect(find(light, "building").paint).toMatchObject({
      "fill-color": calm.building,
      "fill-outline-color": calm.buildingOutline,
    });
    expect(find(light, "building-3d").paint?.["fill-extrusion-color"]).toBe(calm.building);
  });

  it("hides point-of-interest icons and labels, so only siteless pins carry meaning", () => {
    expect(find(light, "poi_r1").layout?.visibility).toBe("none");
    expect(find(light, "label_city").layout?.visibility).toBeUndefined();
  });

  it("greys the labels and gives them a halo of the ground colour", () => {
    expect(find(light, "label_city").paint).toMatchObject({
      "text-color": calm.label,
      "text-halo-color": calm.background,
    });
    expect(find(light, "highway-name-minor").paint?.["text-color"]).toBe(calm.roadLabel);
    expect(find(light, "water_name").paint?.["text-color"]).toBe(calm.waterLabel);
  });

  it("uses the dark palette over the dark style", () => {
    const dark = calmStyle(FIXTURE, "dark");
    expect(find(dark, "background").paint?.["background-color"]).toBe(PALETTE.dark.basemap.background);
    expect(find(dark, "road_minor").paint?.["line-color"]).toBe(PALETTE.dark.basemap.road);
    expect(find(dark, "natural_earth").paint?.["raster-saturation"]).toBe(-1);
  });

  it("keeps a layer's other paint and layout properties", () => {
    const style = {
      ...FIXTURE,
      layers: [
        layer({
          id: "water",
          type: "fill",
          source: "o",
          "source-layer": "water",
          paint: { "fill-antialias": false },
        }),
      ],
    };
    expect(find(calmStyle(style, "light"), "water").paint).toEqual({
      "fill-antialias": false,
      "fill-color": calm.water,
    });
  });

  it("does not change the style it was given", () => {
    const copy = structuredClone(FIXTURE);
    calmStyle(FIXTURE, "dark");
    expect(FIXTURE).toEqual(copy);
  });

  it("keeps the sources, glyphs and layer order", () => {
    expect(light.sources).toBe(FIXTURE.sources);
    expect(light.glyphs).toBe(FIXTURE.glyphs);
    expect(light.layers.map((l) => l.id)).toEqual(FIXTURE.layers.map((l) => l.id));
  });
});

describe("withoutPoiIcons", () => {
  it("hides only the poi layers", () => {
    const style = withoutPoiIcons(FIXTURE);
    expect(find(style, "poi_r1").layout).toMatchObject({ visibility: "none", "icon-image": "{class}" });
    expect(find(style, "park")).toBe(find(FIXTURE, "park"));
  });
});
