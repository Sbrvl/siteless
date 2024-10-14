import { afterEach, describe, expect, it, vi } from "vitest";
import { basemapSource, loadBasemap, mapThemeFor } from "./basemap";
import { PALETTE } from "./palette";

const STYLE = {
  version: 8,
  sources: {},
  layers: [
    { id: "background", type: "background" },
    { id: "poi_r1", type: "symbol", source: "o", "source-layer": "poi", layout: {} },
  ],
};

afterEach(() => vi.unstubAllGlobals());

describe("mapThemeFor", () => {
  it("follows the app theme by default, and a chosen basemap wins", () => {
    expect(mapThemeFor("default", "dark")).toBe("dark");
    expect(mapThemeFor("default", "light")).toBe("light");
    expect(mapThemeFor("dark", "light")).toBe("dark");
    expect(mapThemeFor("bright", "dark")).toBe("light");
  });
});

describe("basemapSource", () => {
  it("loads liberty for a light map and the dark style for a dark one", () => {
    expect(basemapSource("default", "light").url).toMatch(/styles\/liberty$/);
    expect(basemapSource("default", "dark").url).toMatch(/styles\/dark$/);
    expect(basemapSource("dark", "light").url).toMatch(/styles\/dark$/);
    expect(basemapSource("bright", "light").url).toMatch(/styles\/bright$/);
  });

  it("calms the default and dark maps, and only hides POIs on Bright", () => {
    const calm = basemapSource("dark", "light").restyle(STYLE as never);
    expect(calm.layers[0]).toMatchObject({ paint: { "background-color": PALETTE.dark.basemap.background } });
    const bright = basemapSource("bright", "light").restyle(STYLE as never);
    expect(bright.layers[0]).toEqual(STYLE.layers[0]);
    expect(bright.layers[1]).toMatchObject({ layout: { visibility: "none" } });
  });
});

describe("loadBasemap", () => {
  const source = basemapSource("default", "light");

  it("fetches and restyles the style", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json(STYLE)),
    );
    const style = await loadBasemap(source);
    expect(style.layers[0]).toMatchObject({
      paint: { "background-color": PALETTE.light.basemap.background },
    });
  });

  it("says when the tile server fails", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response("down", { status: 503 })),
    );
    await expect(loadBasemap(source)).rejects.toThrow("The map style did not load (HTTP 503).");
  });

  it("refuses something that is not a style", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ hello: "world" })),
    );
    await expect(loadBasemap(source)).rejects.toThrow("not a MapLibre style");
  });
});
