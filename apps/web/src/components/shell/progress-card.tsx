"use client";

import { useEffect, useRef, useState } from "react";
import type { RunProgress } from "@/lib/api/run-events";
import { isTerminal } from "@/lib/format";
import { connectionNotice, runNumbers } from "@/lib/run-numbers";
import { formatElapsed, foundLine, searchLine, slowNote } from "@/lib/run-progress";
import type { useRunResults } from "./use-run-results";

/** Screen readers hear the progress at most this often, so a fast run does not talk over itself. */
const ANNOUNCE_MS = 10_000;

type ProgressCardProps = {
  where: string;
  done: number;
  total: number;
  /** Places stored so far; they appear on the map and in the list as each search lands. */
  found: number;
  /** When the search was queued (ms), for the elapsed timer: the one start every fetch of the run knows. */
  queuedAt: number;
  progress: RunProgress;
  cancelling: boolean;
  onCancel: () => void;
};

/**
 * The running search, bottom centre over the map: searches done of all, the one in flight, time
 * elapsed, places found so far, and Cancel. A moving segment on the bar shows a search is in flight.
 */
export function ProgressCard(props: ProgressCardProps) {
  const { where, done, total, found, queuedAt, progress, cancelling, onCancel } = props;
  const now = useNow();
  const percent = total ? Math.round((done / total) * 100) : 0;
  const notice = connectionNotice("searching", progress.connection);
  const line = notice ?? searchLine(progress);
  const note = slowNote(progress, now);
  const announced = useThrottled(`Searching ${line}. ${foundLine(found)}.${note ? ` ${note}` : ""}`);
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
        className="relative mt-2 h-1 overflow-hidden rounded-full bg-white/20"
      >
        <i
          className="absolute inset-y-0 left-0 block bg-action-on-ink transition-[width] duration-(--duration-slow) ease-out"
          style={{ width: `${percent}%` }}
        />
        {/* No motion while live updates are lost; reduced motion gets a still, lighter track. */}
        {!notice && (
          <i
            data-testid="in-flight"
            className="absolute inset-y-0 left-0 block w-1/3 animate-indeterminate bg-action-on-ink/60 motion-reduce:w-full motion-reduce:animate-none motion-reduce:bg-white/25"
          />
        )}
      </div>
      <div className="mt-2 flex items-center justify-between gap-3 text-xs">
        <p className="min-w-0 truncate opacity-75">{line}</p>
        <span className="shrink-0 tabular-nums opacity-75">{formatElapsed(now - queuedAt)}</span>
      </div>
      <div className="mt-1 flex items-center justify-between gap-3">
        <p className="min-w-0 truncate text-xs opacity-75">{foundLine(found)}</p>
        <button
          type="button"
          onClick={onCancel}
          disabled={cancelling}
          className="shrink-0 rounded-full px-2 py-0.5 text-sm font-medium text-action-on-ink hover:bg-white/10 disabled:opacity-60"
        >
          {cancelling ? "Cancelling…" : "Cancel"}
        </button>
      </div>
      {note && <p className="mt-1 text-xs opacity-75">{note}</p>}
      <p role="status" aria-live="polite" className="sr-only">
        {announced}
      </p>
    </section>
  );
}

/** The time now, refreshed every second while mounted. */
function useNow() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

/** `text`, updated at most every ANNOUNCE_MS; the latest change always lands in the end. */
function useThrottled(text: string) {
  const [shown, setShown] = useState(text);
  const last = useRef(0);
  useEffect(() => {
    if (text === shown) return;
    const wait = Math.max(0, last.current + ANNOUNCE_MS - Date.now());
    const timer = setTimeout(() => {
      last.current = Date.now();
      setShown(text);
    }, wait);
    return () => clearTimeout(timer);
  }, [text, shown]);
  return shown;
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
        found={results.leads.data?.length ?? 0}
        queuedAt={Date.parse(run.created_at)}
        progress={results.progress}
        cancelling={results.cancel.isPending || run.cancel_requested}
        onCancel={() => results.cancel.mutate()}
      />
    </div>
  );
}
