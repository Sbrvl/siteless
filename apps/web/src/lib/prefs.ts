"use client";

import { useSyncExternalStore } from "react";

/** Choices saved in this browser: the view runs open in, the export format, the table's columns. */
export type Prefs = {
  view: "map" | "table";
  exportFormat: "csv" | "json" | "hubspot";
  columns: string[] | null;
};

export const DEFAULT_PREFS: Prefs = { view: "map", exportFormat: "csv", columns: null };

const KEY = "siteless:prefs";
const listeners = new Set<() => void>();
let cached: { raw: string | null; value: Prefs } = { raw: null, value: DEFAULT_PREFS };

const VIEWS: readonly unknown[] = ["map", "table"];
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
  const { view, exportFormat, columns } = saved;
  return {
    view: VIEWS.includes(view) ? (view as Prefs["view"]) : DEFAULT_PREFS.view,
    exportFormat: FORMATS.includes(exportFormat)
      ? (exportFormat as Prefs["exportFormat"])
      : DEFAULT_PREFS.exportFormat,
    columns:
      Array.isArray(columns) && columns.every((id) => typeof id === "string")
        ? columns
        : DEFAULT_PREFS.columns,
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
