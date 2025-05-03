"use client";

import { useMemo } from "react";
import { planAreas, usePlan } from "@/components/plan/use-plan";
import type { Place } from "@/lib/api/client";
import { usePlaces } from "@/lib/api/queries";
import { searchText } from "@/lib/format";
import { usePrefs } from "@/lib/prefs";
import { applyResults, mapPlaces } from "@/lib/results";
import { shellMode, type ShellState } from "@/lib/shell-url";
import { useRunResults } from "./use-run-results";

const NO_PLACES: Place[] = [];

/**
 * What the screen lists and draws, for the mode the URL is in: the explorer's places in view, a
 * run's results through the pills and sort, or a plan's areas; and the search the box shows.
 */
export function useScreenData(state: ShellState) {
  const mode = shellMode(state);
  const prefs = usePrefs();
  // The stage pills count every stage in view, so the counts come from the unfiltered page (cached
  // from before a stage was picked) while the list asks the API for the stage's best 500.
  const everyStage = usePlaces(state.bbox, null, mode === "explore");
  const oneStage = usePlaces(state.bbox, state.status, mode === "explore" && state.status !== null);
  const explorer = state.status ? oneStage : everyStage;
  const explorerCounts = everyStage.data?.counts;
  const results = useRunResults(mode === "run" ? state.run : null, state.shape);
  const planning = usePlan(state, mode === "plan");

  const explorerRows = explorer.data?.places ?? NO_PLACES;
  const runRows = results.leads.data ?? NO_PLACES;
  const centre = results.run.data?.center ?? null;
  const rows = useMemo(() => {
    if (mode === "explore") return explorerRows;
    if (mode === "run") return applyResults(runRows, state.pills, state.sort, centre);
    return NO_PLACES;
  }, [mode, explorerRows, runRows, state.pills, state.sort, centre]);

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
          ? planAreas(runPlan, state.shape)
          : [],
    [mode, planning.areas, runPlan, runRows.length, state.shape],
  );

  const run = results.run.data;
  // The search as the box shows it, as typed; the plan's title puts it in sentence case.
  const searched =
    mode === "plan" ? { niche: state.niche, region: state.area ? "this area" : state.where } : null;
  const boxText =
    mode === "run" && run
      ? searchText(run, state.shape !== null)
      : searched
        ? `${searched.niche} in ${searched.region}`
        : "";
  // The trade on screen, for "Search this area": the plan's, or the run's.
  const trade = mode === "plan" ? state.niche : mode === "run" ? (run?.niche ?? "") : "";

  return {
    areas,
    searched,
    boxText,
    trade,
    mode,
    explorer,
    explorerCounts,
    results,
    planning,
    rows,
    pins,
    singleKeys: prefs.singleKeys,
    exportFormat: prefs.exportFormat,
  };
}
