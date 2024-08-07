"use client";

import { useRouter } from "next/navigation";
import { MapShell } from "@/components/map/map-shell";
import { SearchBox } from "@/components/search/search-box";
import { ErrorState } from "@/components/states/error-state";
import { SkeletonRows } from "@/components/states/skeleton-rows";
import { Button } from "@/components/ui/button";
import { useRuns } from "@/lib/api/queries";
import { isLive } from "@/lib/runs";
import { planHref } from "@/lib/search";
import { KeyCallout } from "./key-callout";
import { RecentRuns } from "./recent-runs";
import { WorldMap, type RunMark } from "./world-map";

function Steps() {
  return (
    <div className="float-card">
      <p>
        Type a trade and a place anywhere. siteless plans the search and shows the cost before anything is
        spent.
      </p>
      <ol className="steps">
        <li>
          <b>1</b>Plan: terms in the local language and the cities to cover. Free.
        </li>
        <li>
          <b>2</b>Run: map listings are searched and each business is checked for a real website.
        </li>
        <li>
          <b>3</b>Triage the leads on the map or in the table, then export CSV, JSON or HubSpot.
        </li>
      </ol>
    </div>
  );
}

function Legend({ live }: { live: boolean }) {
  return (
    <div className="map-legend">
      <span>
        <i className="lg-run" />
        Run
      </span>
      {live && (
        <span>
          <i className="lg-run live" />
          Running now
        </span>
      )}
    </div>
  );
}

/** The world map of past runs, the search box and the recent runs; the empty state on a first visit. */
export function HomeView() {
  const router = useRouter();
  const runs = useRuns();
  const search = <SearchBox onSearch={(request) => router.push(planHref(request))} />;
  const marks: RunMark[] = (runs.data ?? []).flatMap((run) => {
    const center = run.center;
    return center
      ? [{ id: run.id, city: run.region.split(",")[0], leads: run.leads, live: isLive(run), ...center }]
      : [];
  });
  const map = <WorldMap marks={marks} />;
  const attribution = <div className="map-attr">Natural Earth</div>;

  if (runs.data?.length === 0) {
    return (
      <MapShell world map={map}>
        <div className="float">
          {search}
          <div className="mt-2 grid gap-2">
            <KeyCallout />
          </div>
          <Steps />
        </div>
        {attribution}
      </MapShell>
    );
  }

  let body;
  if (runs.isError) {
    body = (
      <div className="p-4">
        <ErrorState title="Could not load your runs" fix={runs.error.message}>
          <Button size="sm" onClick={() => runs.refetch()}>
            Try again
          </Button>
        </ErrorState>
      </div>
    );
  } else if (!runs.data) {
    body = <SkeletonRows count={6} label="Loading runs" />;
  } else {
    body = <RecentRuns runs={runs.data} />;
  }

  return (
    <MapShell
      world
      map={map}
      paneLabel="Recent runs"
      pane={
        <>
          <div className="pane-search">{search}</div>
          <div className="pane-body">
            <div className="empty:hidden [&>*]:m-4">
              <KeyCallout />
            </div>
            {body}
          </div>
        </>
      }
    >
      <div className="float mobile-only">{search}</div>
      {marks.length > 0 && <Legend live={marks.some((mark) => mark.live)} />}
      {attribution}
    </MapShell>
  );
}
