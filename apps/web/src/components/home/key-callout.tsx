"use client";

import { Info } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import { useHealth } from "@/lib/api/queries";

/**
 * What the home screen should know about the setup: the API is down, the free planner's city database
 * is loading or missing, or searches are free (OpenStreetMap, offline planning). Demo mode and a fully
 * keyed install need no note.
 */
export function KeyCallout() {
  const health = useHealth();
  const recheck = (
    <Button size="sm" onClick={() => health.refetch()} disabled={health.isFetching}>
      {health.isFetching ? "Checking…" : "Check again"}
    </Button>
  );
  if (health.isError) {
    return (
      <ErrorState
        title="The API is not answering"
        fix={
          <>
            <p>Plans and runs go through it. Start the stack, then check again:</p>
            <pre className="code">docker compose up</pre>
          </>
        }
      >
        {recheck}
      </ErrorState>
    );
  }
  const data = health.data;
  if (!data || data.mode !== "live") return null;
  if (data.planner === "deterministic" && data.gazetteer.state === "loading") {
    return <Note>Preparing the city database… Plans can start in a minute or two.</Note>;
  }
  if (data.planner === "deterministic" && data.gazetteer.state === "missing") {
    return (
      <ErrorState
        title="The city database is not loaded"
        fix={
          <>
            <p>The free planner reads places from it. Load it once (about 30 seconds), then check again:</p>
            <pre className="code">siteless gazetteer load</pre>
          </>
        }
      >
        {recheck}
      </ErrorState>
    );
  }
  if (data.place_source !== "osm") return null;
  const planning = data.planner === "deterministic" ? ", planning offline" : "";
  return (
    <Note>
      Free mode: places from OpenStreetMap{planning}. Add a Serper key for more businesses.{" "}
      <Link href="/settings" className="font-medium text-action">
        Settings
      </Link>
    </Note>
  );
}

/** A calm, neutral line about the setup; not an error. */
function Note({ children }: { children: ReactNode }) {
  return (
    <div
      role="status"
      className="flex gap-3 rounded-lg border border-border bg-surface p-4 text-sm text-fg-2"
    >
      <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-fg-3" />
      <p className="min-w-0">{children}</p>
    </div>
  );
}
