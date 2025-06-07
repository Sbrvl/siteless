"use client";

import type { RunProgress } from "@/lib/api/run-events";
import { isTerminal } from "@/lib/format";
import { connectionNotice, runNumbers } from "@/lib/run-numbers";
import type { useRunResults } from "./use-run-results";

type ProgressCardProps = {
  where: string;
  done: number;
  total: number;
  progress: RunProgress;
  cancelling: boolean;
  onCancel: () => void;
};

/** The running search, bottom centre over the map: searches done of all, the last one, and Cancel. */
export function ProgressCard({ where, done, total, progress, cancelling, onCancel }: ProgressCardProps) {
  const percent = total ? Math.round((done / total) * 100) : 0;
  const line =
    connectionNotice("searching", progress.connection) ??
    progress.lastQuery?.query ??
    "Starting the first search…";
  return (
    <section
      aria-label="Search in progress"
      className="pointer-events-auto w-[min(380px,calc(100vw-24px))] animate-rise rounded-xl bg-ink px-4 py-3 text-on-ink shadow-3"
    >
      <div className="flex items-center justify-between gap-3 text-sm">
        <b className="min-w-0 truncate font-semibold">Searching {where}</b>
        <span className="shrink-0 tabular-nums opacity-80">
          {done} / {total}
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="Run progress"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="mt-2 h-1 overflow-hidden rounded-full bg-white/20"
      >
        <i
          className="block h-full bg-action-on-ink transition-[width] duration-(--duration-slow) ease-out"
          style={{ width: `${percent}%` }}
        />
      </div>
      <div className="mt-2 flex items-center justify-between gap-3">
        <p className="min-w-0 truncate text-xs opacity-75" aria-live="polite">
          {line}
        </p>
        <button
          type="button"
          onClick={onCancel}
          disabled={cancelling}
          className="shrink-0 rounded-full px-2 py-0.5 text-sm font-medium text-action-on-ink hover:bg-white/10 disabled:opacity-60"
        >
          {cancelling ? "Cancelling…" : "Cancel"}
        </button>
      </div>
    </section>
  );
}

/** The card while the open run is going: bottom centre on a desktop, under the search on a phone. */
export function RunningSearch({ results }: { results: ReturnType<typeof useRunResults> }) {
  const run = results.run.data;
  const numbers = run ? runNumbers(run, results.progress) : null;
  if (!run || !numbers || isTerminal(numbers.status)) return null;
  return (
    <div className="pointer-events-none absolute top-[116px] left-1/2 z-(--z-map-chrome) -translate-x-1/2 min-[761px]:top-auto min-[761px]:bottom-6 min-[761px]:left-[calc(50%+var(--pane-w)/2)]">
      <ProgressCard
        where={run.region}
        done={numbers.done}
        total={numbers.total}
        progress={results.progress}
        cancelling={results.cancel.isPending || run.cancel_requested}
        onCancel={() => results.cancel.mutate()}
      />
    </div>
  );
}
