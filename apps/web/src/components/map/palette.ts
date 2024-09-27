/** The two map themes. "Default" follows the app theme; "Dark" forces the dark one. */
export type MapTheme = "light" | "dark";

/**
 * Colours drawn into the map itself (canvas pins, GL layers, the restyled basemap), which cannot
 * read CSS variables. Two hues only (D19): red marks a lead, blue marks an action. The lead and
 * action values match --lead and --action in globals.css.
 */
export const PALETTE = {
  light: {
    lead: "#d93025",
    action: "#1a5fd0",
    /** Fill of an outlined pin, a cluster bubble and a badge. */
    surface: "#ffffff",
    /** A has-website dot, a cluster of such places, and stage badges. */
    neutral: "#80868b",
    ink: "#3c4043",
    halo: "#ffffff",
    basemap: {
      background: "#f5f3ef",
      water: "#aad3ee",
      waterLabel: "#3f6f96",
      green: "#d8ebd2",
      greenOpacity: 0.9,
      landuseOpacity: 0.35,
      building: "#ebe8e3",
      buildingOutline: "#e0ddd7",
      road: "#ffffff",
      casing: "#dadce0",
      motorway: "#fde9a9",
      motorwayCasing: "#e9cf86",
      path: "#d5d7db",
      label: "#5f6368",
      roadLabel: "#70757a",
      boundary: "#a8acb3",
      reliefSaturation: -0.7,
    },
  },
  dark: {
    lead: "#f28b82",
    action: "#8ab4f8",
    surface: "#2b2c30",
    neutral: "#9aa0a6",
    ink: "#e8eaed",
    halo: "#202124",
    basemap: {
      background: "#1f2023",
      water: "#1b2b3c",
      waterLabel: "#6f8fae",
      green: "#1f2c24",
      greenOpacity: 0.9,
      landuseOpacity: 0.35,
      building: "#2a2b2f",
      buildingOutline: "#313236",
      road: "#3a3b3f",
      casing: "#2a2b2e",
      motorway: "#4a463a",
      motorwayCasing: "#34322b",
      path: "#34363a",
      label: "#9aa0a6",
      roadLabel: "#8a8f95",
      boundary: "#5f6368",
      reliefSaturation: -1,
    },
  },
} as const;

export type BasemapPalette = (typeof PALETTE)[MapTheme]["basemap"];
