"use client";

import { PlanPane } from "@/components/plan/plan-pane";
import type { Health } from "@/lib/api/client";
import { runLabel } from "@/lib/format";
import { pillsParam, type ShellState } from "@/lib/shell-url";
import { ExplorePane, RunPane, type ListProps } from "./results-pane";
import type { Navigate } from "./use-map-selection";
import type { useScreenData } from "./use-screen-data";

type ScreenPaneProps = {
  state: ShellState;
  data: ReturnType<typeof useScreenData>;
  list: ListProps;
  health: Health | undefined;
  mobile: boolean;
  /** The search as typed, for the plan's title. */
  searched: { niche: string; region: string } | null;
  navigate: Navigate;
};

/** What the panel shows for the URL's mode: the explorer, a plan, or a run's results. */
export function ScreenPane({ state, data, list, health, mobile, searched, navigate }: ScreenPaneProps) {
  const demo = health?.mode === "demo";
  if (data.mode === "plan")
    return (
      <PlanPane
        title={searched ? runLabel(searched) : ""}
        niche={state.niche}
        where={state.where || "the area"}
        planning={data.planning}
        mobile={mobile}
      />
    );
  if (data.mode === "run")
    return (
      <RunPane
        list={list}
        rows={data.rows}
        results={data.results}
        demo={demo}
        pills={state.pills}
        onPills={(pills) => navigate({ f: pillsParam(pills) }, "replace")}
        sort={state.sort}
        onSort={(sort) => navigate({ sort: sort === "best" ? null : sort }, "replace")}
      />
    );
  return (
    <ExplorePane
      list={list}
      rows={data.rows}
      query={data.explorer}
      counts={data.explorerCounts}
      inView={state.bbox !== null}
      status={state.status}
      onStatus={(status) => navigate({ status }, "replace")}
      demoSearches={demo ? (health?.demo_searches ?? []) : []}
    />
  );
}
