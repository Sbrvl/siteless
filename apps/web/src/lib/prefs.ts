"use client";

import { useSyncExternalStore } from "react";
import { BASEMAPS, type Basemap } from "@/components/map/basemap";

/**
 * Choices saved in this browser: the export format, the map's layers menu (basemap, lead density,
 * show all places), and whether single-key shortcuts are on (WCAG 2.1.4 lets people turn them off).
 */
export type Prefs = {
  exportFormat: "csv" | "json" | "hubspot";
  basemap: Basemap;
  density: boolean;
  showAll: boolean;
  singleKeys: boolean;
};

export const DEFAULT_PREFS: Prefs = {
  exportFormat: "csv",
  basemap: "default",
  density: false,
  showAll: false,
  singleKeys: true,
};

const KEY = "siteless:prefs";
const listeners = new Set<() => void>();
let cached: { raw: string | null; value: Prefs } = { raw: null, value: DEFAULT_PREFS };

const FORMATS: readonly unknown[] = ["csv", "json", "hubspot"];

/**
 * localStorage can hold anything, so each field is checked and a bad one falls back to its default
 * instead of breaking the page.
 */
export function parsePrefs(raw: string | null): Prefs {
  let saved: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(raw ?? "{}");
    if (parsed && typeof parsed === "object") saved = parsed as Record<string, unknown>;
  } catch {
    // Corrupt JSON: every field takes its default below.
  }
  const { exportFormat, basemap, density, showAll, singleKeys } = saved;
  return {
    exportFormat: FORMATS.includes(exportFormat)
      ? (exportFormat as Prefs["exportFormat"])
      : DEFAULT_PREFS.exportFormat,
    basemap: (BASEMAPS as readonly unknown[]).includes(basemap)
      ? (basemap as Basemap)
      : DEFAULT_PREFS.basemap,
    density: typeof density === "boolean" ? density : DEFAULT_PREFS.density,
    showAll: typeof showAll === "boolean" ? showAll : DEFAULT_PREFS.showAll,
    singleKeys: typeof singleKeys === "boolean" ? singleKeys : DEFAULT_PREFS.singleKeys,
  };
}

function read(): Prefs {
  const raw = window.localStorage.getItem(KEY);
  if (raw === cached.raw) return cached.value;
  cached = { raw, value: parsePrefs(raw) };
  return cached.value;
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

export function setPrefs(change: Partial<Prefs>) {
  window.localStorage.setItem(KEY, JSON.stringify({ ...read(), ...change }));
  listeners.forEach((listener) => listener());
}

/** The saved prefs; the server renders the defaults and the browser's choice follows on hydration. */
export function usePrefs(): Prefs {
  return useSyncExternalStore(subscribe, read, () => DEFAULT_PREFS);
}
