import type { LayerProps } from "react-map-gl/maplibre";
import { describe, expect, it } from "vitest";
import { areaLayers, drawLayers, LABELS_ZOOM, LAYER, placeLayers, SITE_DOTS_ZOOM } from "./layers";
import { PALETTE } from "./palette";

const off = { showAll: false, density: false, selectedId: null };
const byId = (layers: LayerProps[], id: string) => {
  const found = layers.find((layer) => layer.id === id);
  if (!found) throw new Error(`no layer ${id}`);
  return found as {
    minzoom?: number;
    filter?: unknown;
    layout?: Record<string, unknown>;
    paint?: Record<string, unknown>;
  };
};

describe("placeLayers", () => {
  it("hides has-site dots until street zoom, unless every place is shown", () => {
    expect(byId(placeLayers("light", off), LAYER.sites).minzoom).toBe(SITE_DOTS_ZOOM);
    expect(byId(placeLayers("light", { ...off, showAll: true }), LAYER.sites).minzoom).toBe(0);
  });

  it("counts leads in cluster bubbles, or every place when all are shown", () => {
    const leadsOnly = byId(placeLayers("light", off), LAYER.clusters);
    expect(leadsOnly.layout?.["text-field"]).toEqual(["to-string", ["get", "leads"]]);
    expect(JSON.stringify(leadsOnly.filter)).toContain('[">",["get","leads"],0]');
    const all = byId(placeLayers("light", { ...off, showAll: true }), LAYER.clusters);
    expect(all.layout?.["text-field"]).toEqual(["get", "point_count_abbreviated"]);
  });

  it("shows the density layer only when asked", () => {
    expect(byId(placeLayers("light", off), LAYER.density).layout).toEqual({ visibility: "none" });
    expect(byId(placeLayers("light", { ...off, density: true }), LAYER.density).layout).toEqual({
      visibility: "visible",
    });
  });

  it("names pins from street zoom", () =>
    expect(byId(placeLayers("light", off), LAYER.labels).minzoom).toBe(LABELS_ZOOM));

  it("lifts the selected place into its own layer", () => {
    const selected = byId(placeLayers("light", { ...off, selectedId: 42 }), LAYER.selected);
    expect(JSON.stringify(selected.filter)).toContain('["==",["get","id"],42]');
    expect(JSON.stringify(byId(placeLayers("light", off), LAYER.selected).filter)).toContain(
      '["==",["get","id"],-1]',
    );
  });

  it("never lets a stage dot push a pin's name off the map", () => {
    const layers = placeLayers("light", off);
    expect(byId(layers, LAYER.badges).layout?.["icon-ignore-placement"]).toBe(true);
    expect(byId(layers, LAYER.selectedBadge).layout?.["icon-ignore-placement"]).toBe(true);
  });

  it("moves only the small selected layers when the selection changes", () => {
    const a = placeLayers("light", { ...off, selectedId: 1 });
    const b = placeLayers("light", { ...off, selectedId: 2 });
    const changed = a.filter((layer, i) => JSON.stringify(layer) !== JSON.stringify(b[i])).map((l) => l.id);
    expect(changed).toEqual([LAYER.selected, LAYER.selectedBadge]);
    expect(b.at(-1)?.id).toBe(LAYER.selectedBadge);
  });

  it("draws the halos from feature-state, so hover never re-renders React", () => {
    const halo = byId(placeLayers("light", off), LAYER.leadFocus);
    expect(JSON.stringify(halo.paint?.["circle-opacity"])).toContain('"feature-state","hover"');
    expect(JSON.stringify(halo.paint?.["circle-opacity"])).toContain('"feature-state","selected"');
  });

  it("uses no colour but the theme's lead red and neutrals (D19)", () => {
    for (const theme of ["light", "dark"] as const) {
      const { lead, ink, halo } = PALETTE[theme];
      const red = Number.parseInt(lead.slice(1), 16);
      const leadRgb = `rgba(${red >> 16}, ${(red >> 8) & 255}, ${red & 255}`;
      const colours = JSON.stringify([
        ...placeLayers(theme, { ...off, density: true }),
        ...areaLayers(theme).shapes,
      ]).match(/#[0-9a-f]{6}|rgba\([^)]*\)/gi);
      for (const colour of colours ?? [])
        expect([ink, halo, "rgba(0, 0, 0, 0)"].includes(colour) || colour.startsWith(leadRgb)).toBe(true);
    }
  });
});

describe("drawLayers", () => {
  it("draws the area being drawn in the action blue", () =>
    expect(JSON.stringify(drawLayers("dark"))).toContain(PALETTE.dark.action));
});
