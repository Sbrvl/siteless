"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useMemo, useState } from "react";
import { LeadList, type Hover } from "@/components/leads/lead-list";
import { LeadPanel } from "@/components/leads/lead-panel";
import { ErrorState } from "@/components/states/error-state";
import { SkeletonRows } from "@/components/states/skeleton-rows";
import { Button } from "@/components/ui/button";
import { DownloadIcon, ListIcon, MapIcon } from "@/components/ui/icons";
import { api, unwrap } from "@/lib/api/client";
import { keys, useHealth, useLeads, useRun } from "@/lib/api/queries";
import { useRunEvents } from "@/lib/api/run-events";
import { isTerminal } from "@/lib/format";
import { filterLeads, leadFiltersFor } from "@/lib/leads";
import type { SearchFilters } from "@/lib/search";
import { currentStatus, RunHeader } from "./run-header";

// MapLibre needs the DOM and WebGL, so the map renders in the browser only.
const LeadMap = dynamic(() => import("@/components/leads/lead-map"), {
  ssr: false,
  loading: () => <div className="h-full w-full bg-surface-hover" />,
});

const EXPORTS = [
  ["csv", "CSV"],
  ["hubspot", "HubSpot"],
  ["json", "JSON"],
] as const;

function Exports({ runId }: { runId: string }) {
  return (
    <div role="group" aria-label="Export leads" className="flex items-center gap-1">
      {EXPORTS.map(([format, label]) => (
        <a
          key={format}
          href={`/api/runs/${runId}/export?format=${format}`}
          download
          title="Check the anti-spam law where your leads are before any cold outreach."
          className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border-control bg-surface px-2.5 text-small font-medium text-text hover:bg-surface-hover"
        >
          <DownloadIcon width={14} height={14} />
          {label}
        </a>
      ))}
    </div>
  );
}

export function RunView({ id, search }: { id: string; search: SearchFilters }) {
  const client = useQueryClient();
  const run = useRun(id);
  const leadsQuery = useLeads(id);
  const health = useHealth();
  const [filters, setFilters] = useState(() => leadFiltersFor(search));
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [hover, setHover] = useState<Hover>(null);
  const [mobileView, setMobileView] = useState<"list" | "map">("list");

  const progress = useRunEvents(
    id,
    {
      // Refetches already in flight finish instead of restarting, so a fast run cannot starve the list.
      onLeads: () => client.invalidateQueries({ queryKey: keys.leads(id) }, { cancelRefetch: false }),
      onEnd: () => {
        client.invalidateQueries({ queryKey: keys.run(id) });
        client.invalidateQueries({ queryKey: keys.leads(id) });
        client.invalidateQueries({ queryKey: keys.runs });
      },
      onDrop: () => {
        client.invalidateQueries({ queryKey: keys.run(id) });
        client.invalidateQueries({ queryKey: keys.leads(id) }, { cancelRefetch: false });
      },
    },
    run.data !== undefined && isTerminal(run.data.status),
  );
  const cancel = useMutation({
    mutationFn: async () =>
      unwrap(await api.POST("/runs/{run_id}/cancel", { params: { path: { run_id: id } } })),
    onSettled: () => client.invalidateQueries({ queryKey: keys.run(id) }),
  });

  const all = useMemo(() => leadsQuery.data ?? [], [leadsQuery.data]);
  const leads = useMemo(() => filterLeads(all, filters), [all, filters]);
  const selected = all.find((lead) => lead.id === selectedId);
  const closePanel = useCallback(() => setSelectedId(null), []);

  if (run.isError) {
    return (
      <div className="mx-auto max-w-[640px] px-4 py-16">
        <ErrorState title="Could not open this run" fix={run.error.message}>
          <Link
            href="/runs"
            className="inline-flex h-8 items-center rounded-md bg-accent px-3 font-medium text-accent-fg"
          >
            All runs
          </Link>
        </ErrorState>
      </div>
    );
  }
  if (!run.data) return <SkeletonRows count={8} label="Loading the run" />;

  const status = currentStatus(run.data.status, progress.status);
  const running = !isTerminal(status);
  return (
    <div className="flex h-[calc(100dvh-49px)] flex-col">
      <RunHeader
        run={run.data}
        progress={progress}
        leads={all.length}
        fresh={all.filter((lead) => lead.is_new).length}
        demo={health.data?.mode === "demo"}
        actions={
          <>
            {running && (
              <Button
                onClick={() => cancel.mutate()}
                disabled={cancel.isPending || run.data.cancel_requested}
              >
                {cancel.isPending || run.data.cancel_requested ? "Cancelling…" : "Cancel"}
              </Button>
            )}
            {all.length > 0 && <Exports runId={id} />}
          </>
        }
      />
      {cancel.isError && (
        <p role="alert" className="px-4 py-2 text-small text-danger lg:px-6">
          {cancel.error.message}
        </p>
      )}
      <div className="relative grid min-h-0 flex-1 md:grid-cols-[minmax(360px,45%)_1fr]">
        <div
          className={`min-h-0 flex-col border-border md:flex md:border-r ${mobileView === "list" ? "flex" : "hidden"}`}
        >
          <LeadList
            leads={leads}
            total={all.length}
            running={running}
            loading={leadsQuery.isPending}
            error={
              leadsQuery.isError
                ? { message: leadsQuery.error.message, retry: () => leadsQuery.refetch() }
                : undefined
            }
            filters={filters}
            onFiltersChange={setFilters}
            selectedId={selectedId}
            onSelect={setSelectedId}
            hover={hover}
            onHover={setHover}
          />
        </div>
        <div className={`min-h-0 md:block ${mobileView === "map" ? "block" : "hidden"}`}>
          <LeadMap
            leads={leads}
            selectedId={selectedId}
            onSelect={setSelectedId}
            hover={hover}
            onHover={setHover}
          />
        </div>
        {selected && (
          <div className="absolute inset-y-0 right-0 z-20 w-full md:w-[400px]">
            <LeadPanel lead={selected} runId={id} onClose={closePanel} />
          </div>
        )}
        <button
          type="button"
          onClick={() => setMobileView(mobileView === "list" ? "map" : "list")}
          className="fixed bottom-5 left-1/2 z-10 inline-flex h-11 -translate-x-1/2 items-center gap-2 rounded-full bg-text px-5 font-medium text-bg shadow-md md:hidden"
        >
          {mobileView === "list" ? <MapIcon /> : <ListIcon />}
          {mobileView === "list" ? "Map" : "List"}
        </button>
      </div>
    </div>
  );
}
