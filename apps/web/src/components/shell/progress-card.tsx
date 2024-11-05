"use client";

import type { RunProgress } from "@/lib/api/run-events";
import { connectionNotice } from "@/lib/run-numbers";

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
