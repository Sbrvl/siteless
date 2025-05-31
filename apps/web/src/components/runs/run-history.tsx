"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { EmptyState } from "@/components/states/empty-state";
import { ErrorState } from "@/components/states/error-state";
import { SkeletonRows } from "@/components/states/skeleton-rows";
import { Button } from "@/components/ui/button";
import { api, unwrap, type Run } from "@/lib/api/client";
import { keys, useHealth, useRuns } from "@/lib/api/queries";
import { formatDuration, formatNumber, formatUsd, formatWhen } from "@/lib/format";
import { isLive, runQueries } from "@/lib/runs";
import { RunStatusBadge } from "./run-status-badge";

type Segment = "all" | "running" | "done" | "problems";
const SEGMENTS: [Segment, string, (run: Run) => boolean][] = [
  ["all", "All", () => true],
  ["running", "Running", isLive],
  ["done", "Done", (run) => run.status === "done"],
  ["problems", "Problems", (run) => ["failed", "capped", "cancelled"].includes(run.status)],
];

function RunAgain({ run }: { run: Run }) {
  const client = useQueryClient();
  const router = useRouter();
  const rerun = useMutation({
    mutationFn: async () =>
      unwrap(await api.POST("/runs/{run_id}/rerun", { params: { path: { run_id: run.id } } })),
    onSuccess: (next) => {
      client.invalidateQueries({ queryKey: keys.runs });
      router.push(`/runs/${next.id}`);
    },
  });
  return (
    <>
      <button type="button" className="linkbtn" onClick={() => rerun.mutate()} disabled={rerun.isPending}>
        {rerun.isPending ? "Starting…" : "Run again"}
      </button>
      {rerun.isError && <span className="text-danger"> · {rerun.error.message}</span>}
    </>
  );
}

function Row({ run, demo }: { run: Run; demo: boolean }) {
  const { done, total } = runQueries(run);
  const took = formatDuration(run.started_at, run.finished_at);
  return (
    <tr>
      <td className="name">
        <Link className="rowlink" href={`/runs/${run.id}`}>
          {run.niche}
        </Link>
      </td>
      <td>
        {run.region} <span className="mono text-fg-3">{run.country}</span>
      </td>
      <td>
        <RunStatusBadge status={run.status} />
        {isLive(run) && (
          <span className="mono text-fg-3">
            {" "}
            {done}/{total}
          </span>
        )}
        {run.status === "failed" && (
          <span className="text-2 text-fg-2">
            {run.error && ` · ${run.error}`} · <RunAgain run={run} />
          </span>
        )}
      </td>
      <td className="num r">{formatNumber(run.leads)}</td>
      <td className="num r hide-m">{formatNumber(run.new_leads)}</td>
      <td className="num r hide-m">{formatNumber(run.cost?.queries ?? 0)}</td>
      <td className="num r hide-m">{demo ? "—" : formatNumber(run.cost?.credits ?? 0)}</td>
      <td className="num r hide-m">{demo ? "free" : formatUsd(run.cost?.usd ?? 0)}</td>
      <td className="hide-m text-fg-2">{formatWhen(run.created_at)}</td>
      <td className="num r hide-m text-fg-2">{took ?? "—"}</td>
    </tr>
  );
}

export function RunHistory() {
  const demo = useHealth().data?.mode === "demo";
  const runs = useRuns();
  const [segment, setSegment] = useState<Segment>("all");
  const [country, setCountry] = useState("");
  const [text, setText] = useState("");

  const all = runs.data ?? [];
  const countries = [...new Set(all.map((run) => run.country))].sort();
  const needle = text.trim().toLowerCase();
  const inSegment = SEGMENTS.find(([id]) => id === segment)![2];
  const shown = all.filter(
    (run) =>
      inSegment(run) &&
      (!country || run.country === country) &&
      (!needle || `${run.niche} ${run.region}`.toLowerCase().includes(needle)),
  );
  const sum = (pick: (run: Run) => number) => shown.reduce((total, run) => total + pick(run), 0);
  const spent = sum((run) => run.cost?.usd ?? 0);

  let body;
  if (runs.isError) {
    body = (
      <div className="p-4">
        <ErrorState title="Could not load runs" fix={runs.error.message}>
          <Button size="sm" onClick={() => runs.refetch()}>
            Try again
          </Button>
        </ErrorState>
      </div>
    );
  } else if (!runs.data) {
    body = <SkeletonRows count={6} label="Loading runs" />;
  } else if (all.length === 0) {
    body = (
      <EmptyState
        title="No runs yet."
        description="Search a trade in a place, check the plan, and your runs land here."
      >
        <Link href="/#search" className="btn btn-primary btn-sm">
          New search
        </Link>
      </EmptyState>
    );
  } else if (shown.length === 0) {
    body = <EmptyState title="No runs match." description="Try another status, country or word." />;
  } else {
    body = (
      <table className="table">
        <thead>
          <tr>
            <th scope="col">Trade</th>
            <th scope="col">Place</th>
            <th scope="col">Status</th>
            <th scope="col" className="r">
              Leads
            </th>
            <th scope="col" className="r hide-m">
              New
            </th>
            <th scope="col" className="r hide-m">
              Queries
            </th>
            <th scope="col" className="r hide-m">
              Credits
            </th>
            <th scope="col" className="r hide-m">
              Cost
            </th>
            <th scope="col" className="hide-m">
              Started
            </th>
            <th scope="col" className="r hide-m">
              Took
            </th>
          </tr>
        </thead>
        <tbody>
          {shown.map((run) => (
            <Row key={run.id} run={run} demo={demo} />
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td colSpan={3}>{shown.length === 1 ? "1 run" : `${shown.length} runs`}</td>
            <td className="num r">{formatNumber(sum((run) => run.leads))}</td>
            <td className="num r hide-m">{formatNumber(sum((run) => run.new_leads))}</td>
            <td className="num r hide-m">{formatNumber(sum((run) => run.cost?.queries ?? 0))}</td>
            <td className="num r hide-m">
              {demo ? "—" : formatNumber(sum((run) => run.cost?.credits ?? 0))}
            </td>
            <td className="num r hide-m">{demo ? "free" : formatUsd(spent)}</td>
            <td colSpan={2} className="hide-m" />
          </tr>
        </tfoot>
      </table>
    );
  }

  return (
    <div className="flex h-full flex-col">
      <div className="page-head">
        <h1>Runs</h1>
        {runs.data && (
          <span className="meta">
            {all.length === 1 ? "1 run" : `${all.length} runs`} ·{" "}
            {formatNumber(all.reduce((n, run) => n + run.leads, 0))} leads
            {demo
              ? " · sample data, nothing spent"
              : ` · ${formatUsd(all.reduce((n, run) => n + (run.cost?.usd ?? 0), 0))} spent`}
          </span>
        )}
        <div className="actions">
          <Link className="btn btn-primary" href="/#search">
            New search
          </Link>
        </div>
      </div>
      {all.length > 0 && (
        <div className="toolbar">
          <div className="seg" role="radiogroup" aria-label="Status">
            {SEGMENTS.map(([id, label, test]) => (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={segment === id}
                onClick={() => setSegment(id)}
              >
                {label} <span className="num">{all.filter(test).length}</span>
              </button>
            ))}
          </div>
          <select
            className="select hide-m w-auto"
            aria-label="Country"
            value={country}
            onChange={(e) => setCountry(e.target.value)}
          >
            <option value="">Any country</option>
            {countries.map((code) => (
              <option key={code} value={code}>
                {code}
              </option>
            ))}
          </select>
          <span className="spacer" />
          <input
            className="input hide-m w-56"
            aria-label="Filter by trade or place"
            placeholder="Filter by trade or place"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-auto">{body}</div>
    </div>
  );
}
