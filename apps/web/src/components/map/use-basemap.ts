"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useTheme } from "next-themes";
import { basemapSource, loadBasemap, mapThemeFor, type Basemap } from "./basemap";

/** The restyled basemap for the chosen style and the app theme, fetched once per combination. */
export function useBasemapStyle(basemap: Basemap) {
  const { resolvedTheme } = useTheme();
  const appTheme = resolvedTheme === "dark" ? "dark" : "light";
  const theme = mapThemeFor(basemap, appTheme);
  const source = basemapSource(basemap, appTheme);
  const style = useQuery({
    queryKey: ["basemap", source.url, theme],
    queryFn: ({ signal }) => loadBasemap(source, signal),
    staleTime: Infinity,
    gcTime: Infinity,
    retry: 1,
    // Switching style keeps the old one on screen until the new one is ready, so the map stays put.
    placeholderData: keepPreviousData,
  });
  return { theme, style };
}
