"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { EmptyState } from "@/components/states/empty-state";
import { ErrorState } from "@/components/states/error-state";
import { SkeletonRows } from "@/components/states/skeleton-rows";
import { Button } from "@/components/ui/button";
import { api, unwrap } from "@/lib/api/client";
import { keys, useHealth } from "@/lib/api/queries";
import { formatUsd, isTerminal, runTitle, timeAgo } from "@/lib/format";
import { RunStatusBadge } from "./run-status-badge";

const NUM = "px-3 py-2.5 text-right font-mono tabular-nums";

export function RunHistory() {
  const demo = useHealth().data?.mode === "demo";
  const runs = useQuery({
    queryKey: keys.runs,
    queryFn: async () => unwrap(await api.GET("/runs", { params: { query: { limit: 100 } } })),
    // Keep the statuses of running runs current without SSE for every row.
    refetchInterval: (query) => (query.state.data?.some((run) => !isTerminal(run.status)) ? 3000 : false),
  });

  let body;
  if (runs.isError) {
    body = (
      <ErrorState title="Could not load runs" fix={runs.error.message}>
        <Button onClick={() => runs.refetch()}>Try again</Button>
      </ErrorState>
    );
  } else if (!runs.data) {
    body = <SkeletonRows count={5} label="Loading runs" />;
  } else if (runs.data.length === 0) {
    body = (
      <EmptyState
        title="No runs yet."
        description="Search a trade in a place, check the plan, and your runs land here."
      >
        <Link
          href="/"
          className="inline-flex h-8 items-center rounded-md bg-accent px-3 font-medium text-accent-fg shadow-xs"
        >
          New search
        </Link>
      </EmptyState>
    );
  } else {
    body = (
      <div className="overflow-x-auto rounded-lg border border-border bg-surface">
        <table className="w-full min-w-[640px] text-small">
          <thead>
            <tr className="border-b border-border text-caption text-muted">
              <th scope="col" className="px-3 py-2 text-left font-medium">
                Search
              </th>
              <th scope="col" className="px-3 py-2 text-left font-medium">
                Status
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                Leads
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                New
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                Cost
              </th>
              <th scope="col" className="px-3 py-2 text-right font-medium">
                Started
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {runs.data.map((run) => (
              <tr key={run.id} className="relative hover:bg-surface-hover">
                <td className="px-3 py-2.5">
                  {/* The link covers the row, so the whole row is one target and one tab stop. */}
                  <Link
                    href={`/runs/${run.id}`}
                    className="font-medium text-text after:absolute after:inset-0"
                  >
                    {runTitle(run.niche, run.region)}
                  </Link>
                </td>
                <td className="px-3 py-2.5">
                  <RunStatusBadge status={run.status} />
                </td>
                <td className={NUM}>{run.leads}</td>
                <td className={NUM}>{run.new_leads}</td>
                <td className={`${NUM} text-muted`}>{demo ? "free" : formatUsd(run.cost?.usd ?? 0)}</td>
                <td className="px-3 py-2.5 text-right text-muted">
                  <time dateTime={run.created_at} title={new Date(run.created_at).toLocaleString()}>
                    {timeAgo(run.created_at)}
                  </time>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-[1000px] flex-col gap-6 px-4 py-10">
      <div className="flex items-end justify-between gap-4">
        <h1 className="text-h1 font-semibold">Runs</h1>
        <Link
          href="/"
          className="inline-flex h-8 items-center rounded-md bg-accent px-3 font-medium text-accent-fg shadow-xs"
        >
          New search
        </Link>
      </div>
      {body}
    </div>
  );
}
