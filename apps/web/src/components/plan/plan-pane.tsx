"use client";

import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { useHealth } from "@/lib/api/queries";
import { formatNumber } from "@/lib/format";
import { isTyping } from "@/lib/keyboard";
import { PlanError } from "./plan-error";
import { overLimit, PlanBody, PlanHeader, PlanSkeleton, StartButton } from "./plan-panel";
import { startingPlan, type usePlan } from "./use-plan";

type PlanPaneProps = {
  title: string;
  /** The trade as typed, for the question asked when no place is given. */
  niche: string;
  where: string;
  planning: ReturnType<typeof usePlan>;
  /** On a phone the sheet can hide its foot, so Start run sits on the screen's bottom edge. */
  mobile: boolean;
  /** For a plan of an area on the map: its radius, Redraw and Clear, above the plan. */
  areaControls?: ReactNode;
};

/** The plan step in the panel: what will be searched, what it costs, and the one button that spends. */
export function PlanPane({ title, niche, where, planning, mobile, areaControls }: PlanPaneProps) {
  const { plan, start, settled } = planning;
  const health = useHealth();
  const demo = health.data?.mode === "demo";
  const stored = plan.data;
  const ready =
    settled &&
    stored !== undefined &&
    !startingPlan(start, stored.id) &&
    !overLimit(stored, demo, health.data?.limits);
  const startRun = () => {
    if (ready && stored) start.mutate(stored.id);
  };

  // ⌘↵ starts from anywhere; a plain ↵ too, unless a field, button or link has the key.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Enter" || event.defaultPrevented) return;
      if (!(event.metaKey || event.ctrlKey) && isTyping(event.target)) return;
      if (document.querySelector("[role=dialog],[role=menu]")) return;
      event.preventDefault();
      startRun();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  });

  // A trade with no place and no area is not a search yet.
  if (plan.isPending && plan.fetchStatus === "idle") {
    return (
      <EmptyState
        icon={MapPin}
        title={`Where should ${niche} be searched?`}
        description="Add a place, like “plumbers in Lisbon”, or zoom the map to a town and pick a trade."
      />
    );
  }
  const failed = plan.isError && !plan.isFetching;
  const label =
    stored && startingPlan(start, stored.id)
      ? "Starting…"
      : `Start run · ${demo ? "free" : stored ? `${formatNumber(stored.estimate.credits)} credits` : ""}`;
  const footer = (
    <footer className="flex shrink-0 items-center justify-between gap-2 border-t border-border px-4 py-3">
      <Button onClick={() => plan.refetch()} disabled={!settled}>
        Plan again
      </Button>
      <StartButton label={label} disabled={!ready} onStart={startRun} />
    </footer>
  );
  return (
    <>
      <div className="min-h-0 flex-1 overflow-y-auto" aria-busy={!settled && !failed}>
        {/* One place for the area controls in every state, so a new plan keeps their focus. */}
        {failed ? null : settled && stored ? (
          <PlanHeader stored={stored} demo={demo} title={title} />
        ) : (
          <PlanSkeleton title={title} where={where} />
        )}
        {areaControls}
        {failed ? (
          <div className="p-4">
            <PlanError
              message={plan.error.message}
              examples={demo ? (health.data?.demo_searches ?? []) : []}
              onRetry={() => plan.refetch()}
            />
          </div>
        ) : (
          settled && stored && <PlanBody stored={stored} demo={demo} limits={health.data?.limits} />
        )}
        {start.isError && (
          <p role="alert" className="px-5 py-3 text-sm text-fg-2">
            Could not start the run: {start.error.message}
          </p>
        )}
      </div>
      {failed
        ? null
        : mobile
          ? createPortal(
              <div className="fixed inset-x-0 bottom-0 z-40 bg-surface shadow-3">{footer}</div>,
              document.body,
            )
          : footer}
    </>
  );
}
