import "maplibre-gl/dist/maplibre-gl.css";
import { setWorkerUrl } from "maplibre-gl";

// Muted OpenFreeMap basemaps, so the magenta pins are the only saturated thing on the map.
export const BASEMAPS = {
  light: "https://tiles.openfreemap.org/styles/positron",
  dark: "https://tiles.openfreemap.org/styles/dark",
};

// MapLibre looks for its worker next to its own bundled file, which the bundler does not keep;
// this reference makes the bundler emit the worker as a static asset.
setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);

/** A design token's current value, which changes with the theme class. */
export const cssVar = (name: string) =>
  getComputedStyle(document.documentElement).getPropertyValue(name).trim();
