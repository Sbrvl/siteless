import type { StyleSpecification } from "maplibre-gl";
import { calmStyle, withoutPoiIcons } from "./calm-style";
import type { MapTheme } from "./palette";

/** The basemap choices in the layers menu. Default follows the app theme. */
export const BASEMAPS = ["default", "bright", "dark"] as const;
export type Basemap = (typeof BASEMAPS)[number];

// OpenFreeMap: no key, no request limits.
const STYLE_URLS = {
  liberty: "https://tiles.openfreemap.org/styles/liberty",
  bright: "https://tiles.openfreemap.org/styles/bright",
  dark: "https://tiles.openfreemap.org/styles/dark",
} as const;

export type BasemapSource = { url: string; restyle: (style: StyleSpecification) => StyleSpecification };

/** The theme the map is drawn in: a forced dark basemap wins over a light app, and Bright is light. */
export function mapThemeFor(basemap: Basemap, appTheme: MapTheme): MapTheme {
  if (basemap === "dark") return "dark";
  if (basemap === "bright") return "light";
  return appTheme;
}

/** Which OpenFreeMap style to load and how to restyle it. */
export function basemapSource(basemap: Basemap, appTheme: MapTheme): BasemapSource {
  if (basemap === "bright") return { url: STYLE_URLS.bright, restyle: withoutPoiIcons };
  const theme = mapThemeFor(basemap, appTheme);
  return {
    url: theme === "dark" ? STYLE_URLS.dark : STYLE_URLS.liberty,
    restyle: (style) => calmStyle(style, theme),
  };
}

const isStyle = (value: unknown): value is StyleSpecification =>
  typeof value === "object" &&
  value !== null &&
  (value as { version?: unknown }).version === 8 &&
  Array.isArray((value as { layers?: unknown }).layers);

/** Fetches and restyles a basemap; the error says what failed, for the map's retry message. */
export async function loadBasemap({ url, restyle }: BasemapSource, signal?: AbortSignal) {
  const response = await fetch(url, { signal });
  if (!response.ok) throw new Error(`The map style did not load (HTTP ${response.status}).`);
  const style: unknown = await response.json();
  if (!isStyle(style)) throw new Error("The map style was not a MapLibre style.");
  return restyle(style);
}
