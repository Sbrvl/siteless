import type { ReactNode } from "react";
import { DemoBadge } from "@/components/ui/demo-badge";
import type { Run, RunStatus } from "@/lib/api/client";
import type { Connection, RunProgress } from "@/lib/api/run-events";
import { formatUsd, isTerminal, runTitle, timeAgo } from "@/lib/format";
import { RunStatusBadge, STATUS_LABELS } from "./run-status-badge";

type Stage = { label: string; state: "done" | "active" | "todo" };

const ORDER: RunStatus[] = ["queued", "planning", "searching", "enriching", "done"];

/** Planning, Searching k/N, Enriching, then how it ended. */
export function stages(status: RunStatus, done: number, total: number): Stage[] {
  const at = isTerminal(status) ? 99 : Math.max(1, ORDER.indexOf(status));
  const end = isTerminal(status) ? STATUS_LABELS[status] : "Done";
  const step = (index: number): Stage["state"] => (at > index ? "done" : at === index ? "active" : "todo");
  return [
    { label: "Planning", state: step(1) },
    { label: `Searching ${done}/${total}`, state: status === "searching" ? "active" : step(2) },
    { label: "Enriching", state: step(3) },
    { label: end, state: isTerminal(status) ? "done" : "todo" },
  ];
}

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

function Stat({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col">
      <dt className="text-caption text-muted">{label}</dt>
      <dd className="font-mono text-h2 text-text tabular-nums">{children}</dd>
    </div>
  );
}

type RunHeaderProps = {
  run: Run;
  progress: RunProgress;
  leads: number;
  fresh: number;
  demo: boolean;
  actions: ReactNode;
};

export function RunHeader({ run, progress, leads, fresh, demo, actions }: RunHeaderProps) {
  const status = currentStatus(run.status, progress.status);
  const notice = connectionNotice(status, progress.connection);
  const total = progress.total ?? run.estimate.queries;
  const done = status === "done" ? total : progress.done || run.cost?.queries || 0;
  const usd = Math.max(progress.usd, run.cost?.usd ?? 0);
  const percent = status === "done" ? 100 : total ? Math.round((done / total) * 100) : 0;
  const error = progress.error ?? run.error;

  return (
    <header className="border-b border-border px-4 pt-5 pb-4 lg:px-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="mb-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-small text-muted">
            <RunStatusBadge status={status} />
            <span aria-hidden="true">·</span>
            <span>Started {timeAgo(run.started_at ?? run.created_at)}</span>
            {demo && <DemoBadge />}
          </div>
          <h1 className="truncate text-h1 font-semibold">{runTitle(run.niche, run.region)}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">{actions}</div>
      </div>

      <div className="mt-4 flex flex-col gap-2">
        <div
          role="progressbar"
          aria-label="Run progress"
          aria-valuenow={percent}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-1 overflow-hidden rounded-full bg-surface-active"
        >
          <div
            className={`h-full rounded-full transition-[width] duration-(--dur-base) ease-out motion-reduce:transition-none ${status === "failed" ? "bg-danger" : "bg-accent"}`}
            style={{ width: `${percent}%` }}
          />
        </div>
        <ol aria-label="Stages" className="flex flex-wrap gap-x-5 gap-y-1 text-caption">
          {stages(status, done, total).map((stage) => (
            <li
              key={stage.label}
              aria-current={stage.state === "active" ? "step" : undefined}
              className={`tabular-nums ${stage.state === "active" ? "font-medium text-accent" : stage.state === "done" ? "text-text" : "text-subtle"}`}
            >
              {stage.label}
            </li>
          ))}
        </ol>
      </div>

      {notice && (
        <p role="status" className="mt-3 text-small text-warning">
          {notice}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-3 text-small text-danger">
          {error}
        </p>
      )}
      {progress.failedQueries > 0 && (
        <p className="mt-3 text-small text-warning">
          {progress.failedQueries} of {total} searches failed; the rest of the run went on.
        </p>
      )}

      <dl aria-live="polite" className="mt-4 flex gap-8">
        <Stat label="Leads">{leads}</Stat>
        <Stat label="New">{fresh}</Stat>
        <Stat label="Cost">{demo ? "free" : formatUsd(usd)}</Stat>
      </dl>
    </header>
  );
}
