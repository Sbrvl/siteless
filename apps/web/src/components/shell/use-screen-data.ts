"use client";

import { useMemo } from "react";
import { planAreas, usePlan } from "@/components/plan/use-plan";
import type { Place } from "@/lib/api/client";
import { usePlaces } from "@/lib/api/queries";
import { usePrefs } from "@/lib/prefs";
import { applyResults, mapPlaces } from "@/lib/results";
import { shellMode, type ShellState } from "@/lib/shell-url";
import { useRunResults } from "./use-run-results";

const NO_PLACES: Place[] = [];

/**
 * What the screen lists and draws, for the mode the URL is in: the explorer's places in view, a
 * run's results through the pills and sort, or a plan's areas.
 */
export function useScreenData(state: ShellState) {
  const mode = shellMode(state);
  const prefs = usePrefs();
  const explorer = usePlaces(state.bbox, mode === "explore");
  const results = useRunResults(mode === "run" ? state.run : null);
  const planning = usePlan(state, mode === "plan");

  const explorerRows = explorer.data?.places ?? NO_PLACES;
  const runRows = results.leads.data ?? NO_PLACES;
  const centre = results.run.data?.center ?? null;
  const rows = useMemo(() => {
    if (mode === "explore")
      return state.status ? explorerRows.filter((place) => place.status === state.status) : explorerRows;
    if (mode === "run") return applyResults(runRows, state.pills, state.sort, centre);
    return NO_PLACES;
  }, [mode, explorerRows, runRows, state.status, state.pills, state.sort, centre]);

  // "Show all places" adds the run's places that have a website to the map, as grey dots.
  const showSites = mode === "run" && prefs.showAll && state.pills.leads;
  const pins = useMemo(
    () =>
      mapPlaces(
        showSites ? applyResults(runRows, { ...state.pills, leads: false }, state.sort, centre) : rows,
      ),
    [showSites, runRows, state.pills, state.sort, centre, rows],
  );

  // A run with no places yet shows where it is searching.
  const runPlan = results.run.data?.plan;
  const areas = useMemo(
    () =>
      mode === "plan"
        ? planning.areas
        : mode === "run" && runPlan && !runRows.length
          ? planAreas(runPlan)
          : [],
    [mode, planning.areas, runPlan, runRows.length],
  );

  return {
    areas,
    mode,
    explorer,
    results,
    planning,
    rows,
    pins,
    singleKeys: prefs.singleKeys,
    exportFormat: prefs.exportFormat,
  };
}
