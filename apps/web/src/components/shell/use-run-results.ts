"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api/client";
import { keys, useLeads, useRun } from "@/lib/api/queries";
import { useRunEvents } from "@/lib/api/run-events";
import { isTerminal } from "@/lib/format";
import type { Shape } from "@/lib/shell-url";

/**
 * A run, its places (inside the shape it was drawn as, if any), its live progress over SSE, and
 * Cancel. Nothing is fetched without a run.
 */
export function useRunResults(runId: string | null, shape: Shape | null = null) {
  const client = useQueryClient();
  const run = useRun(runId);
  const leads = useLeads(runId, shape);
  const id = runId ?? "";
  const progress = useRunEvents(
    runId,
    {
      // Refetches already in flight finish instead of restarting, so a fast run cannot starve the list.
      onLeads: () => client.invalidateQueries({ queryKey: keys.leads(id) }, { cancelRefetch: false }),
      onEnd: () => {
        void client.invalidateQueries({ queryKey: keys.run(id) });
        void client.invalidateQueries({ queryKey: keys.leads(id) });
        void client.invalidateQueries({ queryKey: keys.runs });
        void client.invalidateQueries({ queryKey: ["places"] });
      },
      onDrop: () => {
        void client.invalidateQueries({ queryKey: keys.run(id) });
        void client.invalidateQueries({ queryKey: keys.leads(id) }, { cancelRefetch: false });
      },
    },
    run.data !== undefined && isTerminal(run.data.status),
  );
  const cancel = useMutation({
    mutationFn: async () =>
      unwrap(await api.POST("/runs/{run_id}/cancel", { params: { path: { run_id: id } } })),
    onSettled: () => client.invalidateQueries({ queryKey: keys.run(id) }),
  });
  return { run, leads, progress, cancel };
}
