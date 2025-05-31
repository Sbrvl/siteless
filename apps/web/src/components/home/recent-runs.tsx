import Link from "next/link";
import { RunStatusBadge } from "@/components/runs/run-status-badge";
import type { Run } from "@/lib/api/client";
import { formatCount, formatWhen, runLabel } from "@/lib/format";
import { isLive, runQueries } from "@/lib/runs";

function RunRow({ run }: { run: Run }) {
  const { done, total } = runQueries(run);
  return (
    <li>
      <Link
        href={`/runs/${run.id}`}
        className="grid min-h-16 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 border-b border-line px-4 py-2.5 no-underline transition-colors duration-150 hover:bg-hover"
      >
        <span className="truncate font-medium">
          {runLabel(run)} <span className="mono font-normal text-fg-3">{run.country}</span>
        </span>
        <span className="row-span-2 text-2 text-fg-2">{formatWhen(run.created_at)}</span>
        <span className="flex items-center gap-2 overflow-hidden text-2 whitespace-nowrap text-fg-2">
          <RunStatusBadge status={run.status} />
          {isLive(run) && (
            <span className="mono text-fg-2">
              {done}/{total}
            </span>
          )}
          {run.leads > 0 || isLive(run) ? (
            <>
              <span aria-hidden="true" className="text-fg-3">
                ·
              </span>
              {formatCount(run.leads, "lead")}
              <span aria-hidden="true" className="text-fg-3">
                ·
              </span>
              {run.new_leads} new
            </>
          ) : (
            <>
              <span aria-hidden="true" className="text-fg-3">
                ·
              </span>
              no leads
            </>
          )}
        </span>
      </Link>
    </li>
  );
}

/** The ten most recent runs, with how many there are in all. */
export function RecentRuns({ runs }: { runs: Run[] }) {
  return (
    <section aria-labelledby="recent-runs">
      <header className="flex items-center justify-between border-b border-line px-4 py-2.5">
        <h2 id="recent-runs" className="text-3 font-semibold">
          Recent runs
        </h2>
        <Link href="/runs" className="text-2 text-fg-2">
          All {formatCount(runs.length, "run")}
        </Link>
      </header>
      <ul aria-label="Recent runs">
        {runs.slice(0, 10).map((run) => (
          <RunRow key={run.id} run={run} />
        ))}
      </ul>
    </section>
  );
}
