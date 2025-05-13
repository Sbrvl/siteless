import type { Run, RunStatus } from "@/lib/api/client";
import type { Connection, RunProgress } from "@/lib/api/run-events";
import { isTerminal } from "@/lib/format";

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
