"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { DemoBadge } from "@/components/ui/demo-badge";
import { ChevronIcon } from "@/components/ui/icons";
import type { Run, RunStatus } from "@/lib/api/client";
import { useRuns } from "@/lib/api/queries";
import type { Connection, RunProgress } from "@/lib/api/run-events";
import { formatNumber, formatUsd, isTerminal, runLabel } from "@/lib/format";
import { RunStatusBadge } from "./run-status-badge";

/** A terminal status from the run fetch wins: a run swept to failed may never send a final event. */
export const currentStatus = (fetched: RunStatus, streamed: RunStatus | null): RunStatus =>
  isTerminal(fetched) ? fetched : (streamed ?? fetched);

/** Why the numbers may be stale while the run is still going, or null when they are live. */
export function connectionNotice(status: RunStatus, connection: Connection): string | null {
  if (isTerminal(status)) return null;
  if (connection === "offline") return "Offline. Live updates resume when you are back online.";
  if (connection === "reconnecting") return "Connection lost. Reconnecting to live updates…";
  return null;
}

/** Queries done and in all, credits and dollars, merged from the run fetch and the live stream. */
export function runNumbers(run: Run, progress: RunProgress) {
  const status = currentStatus(run.status, progress.status);
  const total = progress.total ?? run.estimate.queries;
  const done = status === "done" ? total : Math.max(progress.done, run.cost?.queries ?? 0);
  return {
    status,
    total,
    done,
    credits: Math.max(progress.credits, run.cost?.credits ?? 0),
    usd: Math.max(progress.usd, run.cost?.usd ?? 0),
    percent: status === "done" ? 100 : total ? Math.round((done / total) * 100) : 0,
  };
}

/**
 * What the run cost, for the table header: nothing until the mode is known, "free" for sample data or
 * a finished run that spent no credits (every search came from the cache), else credits and dollars.
 */
export function costText(demo: boolean | undefined, ended: boolean, credits: number, usd: number) {
  if (demo === undefined) return null;
  if (demo) return "free";
  if (ended && credits === 0) return "free (cached)";
  return `${formatNumber(credits)} credits · ${formatUsd(usd)}`;
}

/** The run's name as a button that opens the ten most recent runs, then "All runs…". */
export function RunSwitcher({ run, level = 1 }: { run: Run; level?: 1 | 2 }) {
  const runs = useRuns();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const Heading = level === 1 ? "h1" : "h2";

  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setOpen(false);
      root.current?.querySelector<HTMLElement>(".switcher")?.focus();
    };
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  const move = (event: React.KeyboardEvent) => {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    const items = [...(root.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
    const at = items.indexOf(document.activeElement as HTMLElement);
    items[(at + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length]?.focus();
  };

  return (
    <div ref={root} className="relative min-w-0">
      <Heading className="min-w-0">
        <button
          type="button"
          className="switcher max-w-full"
          aria-haspopup="menu"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
        >
          <span>{runLabel(run)}</span>
          <ChevronIcon className="icon rotate-90" />
        </button>
      </Heading>
      {open && (
        <div role="menu" aria-label="Switch run" className="menu top-full left-0 mt-1 w-80" onKeyDown={move}>
          {(runs.data ?? []).slice(0, 10).map((other) => (
            <button
              key={other.id}
              type="button"
              role="menuitem"
              className="item"
              aria-current={other.id === run.id ? "true" : undefined}
              onClick={() => {
                setOpen(false);
                router.push(`/runs/${other.id}`);
              }}
            >
              <span className="truncate">{runLabel(other)}</span>
              <span className="aside">{formatNumber(other.leads)}</span>
            </button>
          ))}
          <hr />
          <Link role="menuitem" className="item" href="/runs" onClick={() => setOpen(false)}>
            All runs…
          </Link>
        </div>
      )}
    </div>
  );
}

/** Seconds since a moment, ticking every second while the run is live. */
function useSecondsSince(at: number | null, live: boolean) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!live) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [live]);
  return at === null ? null : Math.max(0, Math.round((now - at) / 1000));
}

type RunSummaryProps = { run: Run; progress: RunProgress; leads: number; noSite: number; demo: boolean };

/** The pane's head: switcher, country and status, the four numbers, the progress line, the last query. */
export function RunSummary({ run, progress, leads, noSite, demo }: RunSummaryProps) {
  const { status, total, done, credits, percent } = runNumbers(run, progress);
  const live = !isTerminal(status);
  const notice = connectionNotice(status, progress.connection);
  const error = progress.error ?? run.error;
  const ago = useSecondsSince(progress.lastQuery?.at ?? null, live);

  return (
    <div className="pane-sec">
      <div className="pane-title">
        <RunSwitcher run={run} />
        <span className="tag">{run.country}</span>
        {demo && <DemoBadge />}
        <span className="spacer" />
        <RunStatusBadge status={status} />
      </div>
      <dl className="stats" aria-live="polite">
        <div>
          <dt>Queries</dt>
          <dd>
            {done}
            <span className="of">/{total}</span>
          </dd>
        </div>
        <div>
          <dt>Credits</dt>
          <dd>{demo || (!live && credits === 0) ? "free" : formatNumber(credits)}</dd>
        </div>
        <div>
          <dt>Leads</dt>
          <dd>{formatNumber(leads)}</dd>
        </div>
        <div>
          <dt>No site</dt>
          <dd>{formatNumber(noSite)}</dd>
        </div>
      </dl>
      <div
        className={`progress ${status === "failed" ? "failed" : ""}`}
        role="progressbar"
        aria-label="Run progress"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <i style={{ width: `${percent}%` }} />
      </div>
      {live && progress.lastQuery && (
        <p className="lastq">
          Last query: “{progress.lastQuery.query}” · {progress.lastQuery.places}{" "}
          {progress.lastQuery.places === 1 ? "place" : "places"} · {ago} s ago
        </p>
      )}
      {notice && (
        <p role="status" className="mt-2 text-2 text-fg-2">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-2 text-danger">
          {error}
        </p>
      )}
      {progress.failedQueries > 0 && (
        <p className="mt-2 text-2 text-fg-2">
          {progress.failedQueries} of {total} searches failed; the rest of the run went on.
        </p>
      )}
    </div>
  );
}
