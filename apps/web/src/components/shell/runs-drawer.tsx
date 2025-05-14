"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { History, RotateCw } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button, buttonClasses } from "@/components/ui/button";
import { Drawer } from "@/components/ui/drawer";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { SkeletonList } from "@/components/ui/skeleton";
import { api, unwrap, type Run } from "@/lib/api/client";
import { keys, useRuns } from "@/lib/api/queries";
import { formatNumber, formatWhen, isTerminal, runLabel } from "@/lib/format";
import { rememberShape, shapeOf } from "@/lib/run-shapes";
import { runHref } from "@/lib/shell-url";
import { AreaOutline } from "./area-outline";

const STATE: Partial<Record<Run["status"], string>> = {
  failed: "Failed",
  cancelled: "Cancelled",
  capped: "Stopped at the limit",
};

function RunItem({ run, onOpen }: { run: Run; onOpen: () => void }) {
  const router = useRouter();
  const client = useQueryClient();
  const shape = shapeOf(run.id);
  const area = shape !== null || Boolean(run.plan.area);
  const again = useMutation({
    mutationFn: async () =>
      unwrap(await api.POST("/runs/{run_id}/rerun", { params: { path: { run_id: run.id } } })),
    onSuccess: (next) => {
      if (shape) rememberShape(next.id, shape);
      void client.invalidateQueries({ queryKey: keys.runs });
      onOpen();
      router.push(runHref(next.id, shape));
    },
  });
  const state = isTerminal(run.status) ? STATE[run.status] : "Running";
  return (
    <li className="border-b border-border px-6 py-3.5">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-base font-semibold text-fg">{runLabel(run, shape !== null)}</p>
          <p className="mt-0.5 text-sm text-fg-3">
            {formatWhen(run.created_at)} · {run.country} · {formatNumber(run.leads)} places
            {run.counts ? (
              <>
                {" · "}
                <span className={run.counts.none > 0 ? "font-semibold text-lead" : "font-semibold"}>
                  {formatNumber(run.counts.none)} no website
                </span>
              </>
            ) : null}
            {state && <> · {state}</>}
          </p>
        </div>
        {area && <AreaOutline shape={shape} />}
      </div>
      <div className="mt-2 flex gap-2">
        <Link href={runHref(run.id, shape)} onClick={onOpen} className={buttonClasses("secondary", "sm")}>
          Open
        </Link>
        <Button
          size="sm"
          variant="quiet"
          icon={RotateCw}
          loading={again.isPending}
          disabled={!isTerminal(run.status)}
          onClick={() => again.mutate()}
        >
          Run again
        </Button>
      </div>
      {again.isError && (
        <p role="alert" className="mt-1 text-sm text-fg-2">
          Could not run it again: {again.error.message}
        </p>
      )}
    </li>
  );
}

/** Every search run, newest first: open one on the map, or run it again. */
export function RunsDrawer({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const runs = useRuns();
  return (
    <Drawer open={open} onOpenChange={onOpenChange} title="Runs" description="Every search, newest first.">
      {runs.isPending && <SkeletonList count={4} label="Loading runs" />}
      {runs.isError && (
        <div className="p-4">
          <ErrorState
            title="Could not load the runs"
            fix={runs.error.message}
            onRetry={() => runs.refetch()}
          />
        </div>
      )}
      {runs.data?.length === 0 && (
        <EmptyState
          icon={History}
          title="No runs yet"
          description="Search a trade in a place and start a run: it shows here."
        />
      )}
      {runs.data && runs.data.length > 0 && (
        <ul aria-label="Runs">
          {runs.data.map((run) => (
            <RunItem key={run.id} run={run} onOpen={() => onOpenChange(false)} />
          ))}
        </ul>
      )}
    </Drawer>
  );
}
