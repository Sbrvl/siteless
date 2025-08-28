"use client";

import { MapPinned, SearchX, SlidersHorizontal } from "lucide-react";
import Link from "next/link";
import { SetupNote } from "@/components/shell/setup-note";
import { ExplorerHeader } from "@/components/results/explorer-header";
import { ResultList, type ResultListProps } from "@/components/results/result-list";
import { ResultTools } from "@/components/results/result-tools";
import { RunHeader } from "@/components/results/run-header";
import { Button, buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { SkeletonList } from "@/components/ui/skeleton";
import { ApiError, type Place, type PlaceStatus } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { STATUS_WORDS } from "@/lib/api/status";
import { isTerminal, runLabel } from "@/lib/format";
import { runCounts } from "@/lib/results";
import { runNumbers } from "@/lib/run-numbers";
import { planHref, type Pills, type Sort } from "@/lib/shell-url";
import type { useRunResults } from "./use-run-results";

export type ListProps = Omit<ResultListProps, "label" | "places" | "loading" | "error" | "empty">;
type Query = { isPending: boolean; isFetching: boolean; error: Error | null; refetch: () => unknown };

const errorOf = (query: Query) =>
  query.error
    ? { message: query.error.message, retry: () => void query.refetch(), retrying: query.isFetching }
    : undefined;

type ExplorePaneProps = {
  list: ListProps;
  rows: Place[];
  query: Query;
  /** Every stage's count in view, whichever stage the list shows. */
  counts: components["schemas"]["PlaceCounts"] | undefined;
  inView: boolean;
  status: PlaceStatus | null;
  onStatus: (status: PlaceStatus | null) => void;
  demoSearches: { niche: string; region: string }[];
};

/** "Your places": every place found so far, in the part of the map on screen. */
export function ExplorePane({
  list,
  rows,
  query,
  counts,
  inView,
  status,
  onStatus,
  demoSearches,
}: ExplorePaneProps) {
  let empty;
  if (counts && counts.total === 0 && !inView) {
    empty = (
      <EmptyState
        icon={MapPinned}
        title="Your map is empty"
        description="Search a trade in a place, like “plumbers in Montreal”."
      >
        {demoSearches.map(({ niche, region }) => (
          <Link
            key={`${niche}|${region}`}
            href={planHref(niche, region)}
            className={buttonClasses("secondary", "sm")}
          >
            {runLabel({ niche, region })}
          </Link>
        ))}
      </EmptyState>
    );
  } else if (status && counts && counts.total > 0) {
    empty = (
      <EmptyState
        title={`No ${STATUS_WORDS[status].toLowerCase()} places here`}
        description="Pick another stage, or move the map."
      >
        <Button size="sm" onClick={() => onStatus(null)}>
          Show every stage
        </Button>
      </EmptyState>
    );
  } else {
    empty = (
      <EmptyState
        icon={SearchX}
        title="No places in this part of the map"
        description="Zoom out to see places from earlier searches, or search a trade here with a chip above."
      />
    );
  }
  return (
    <>
      <ExplorerHeader
        counts={counts}
        failed={Boolean(query.error)}
        inView={inView}
        status={status}
        onStatus={onStatus}
      />
      <SetupNote />
      <ResultList
        {...list}
        label="Your places"
        places={rows}
        loading={query.isPending}
        error={errorOf(query)}
        empty={empty}
      />
    </>
  );
}

type RunPaneProps = {
  list: ListProps;
  /** The run was drawn as a shape. */
  drawn: boolean;
  rows: Place[];
  results: ReturnType<typeof useRunResults>;
  demo: boolean;
  pills: Pills;
  onPills: (pills: Pills) => void;
  sort: Sort;
  onSort: (sort: Sort) => void;
};

/** A run's results: the header with its numbers, the pills and sort, and the list. */
export function RunPane({ list, drawn, rows, results, demo, pills, onPills, sort, onSort }: RunPaneProps) {
  const { run, leads, progress } = results;
  if (run.isError) {
    const missing = run.error instanceof ApiError && run.error.status === 404;
    return (
      <div className="p-4">
        <ErrorState
          title={missing ? "This run does not exist" : "Could not open this run"}
          fix={missing ? "It may have been deleted, or the link is wrong." : run.error.message}
          onRetry={missing ? undefined : () => run.refetch()}
        >
          <Link href="/" className={buttonClasses("quiet", "sm")}>
            Back to your places
          </Link>
        </ErrorState>
      </div>
    );
  }
  if (!run.data) return <SkeletonList count={5} label="Loading the run" />;
  const all = leads.data ?? [];
  const numbers = runNumbers(run.data, progress);
  const running = !isTerminal(numbers.status);
  const empty =
    all.length === 0 ? (
      running ? (
        <SkeletonList
          count={4}
          label="Searching"
          caption="Searching… places appear here as each search finishes."
        />
      ) : (
        <EmptyState
          icon={SearchX}
          title="This search found no places"
          description="Try a nearby town, or a broader trade."
        />
      )
    ) : (
      <EmptyState
        icon={SlidersHorizontal}
        title="No places match these filters"
        description="Turn a filter off to see more."
      >
        <Button size="sm" onClick={() => onPills({ leads: true, rated: false, phone: false, fresh: false })}>
          Clear filters
        </Button>
      </EmptyState>
    );
  return (
    <>
      <RunHeader
        run={run.data}
        drawn={drawn}
        demo={demo}
        counts={runCounts(all)}
        percent={running ? numbers.percent : null}
        failed={numbers.status === "failed" ? (run.data.error ?? "The run failed.") : null}
      />
      <ResultTools
        pills={pills}
        onPills={onPills}
        sort={sort}
        onSort={onSort}
        canSortByDistance={Boolean(run.data.center)}
        shown={rows.length}
        total={all.length}
      />
      <ResultList
        {...list}
        label="Results"
        places={rows}
        loading={leads.isPending}
        error={errorOf(leads)}
        empty={empty}
      />
    </>
  );
}
