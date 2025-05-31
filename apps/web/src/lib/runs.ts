import type { Run } from "@/lib/api/client";
import { isTerminal } from "@/lib/format";

/** Queries searched so far and in the plan; a finished run counts every query as done. */
export function runQueries(run: Run): { done: number; total: number } {
  const total = run.estimate.queries;
  if (run.status === "done") return { done: total, total };
  return { done: Math.min(total, run.cost?.queries ?? 0), total };
}

export const isLive = (run: Run) => !isTerminal(run.status);
