import type { ComponentType } from "react";
import { AlertIcon, CheckIcon, CloseIcon, SkippedIcon } from "@/components/ui/icons";
import type { RunStatus } from "@/lib/api/client";

export const STATUS_LABELS: Record<RunStatus, string> = {
  queued: "Queued",
  planning: "Planning",
  searching: "Searching",
  enriching: "Checking sites",
  done: "Done",
  failed: "Failed",
  cancelled: "Cancelled",
  capped: "Stopped at limit",
};

const ENDED: Partial<Record<RunStatus, { Icon: ComponentType; tone: string }>> = {
  done: { Icon: CheckIcon, tone: "" },
  failed: { Icon: AlertIcon, tone: "failed" },
  cancelled: { Icon: CloseIcon, tone: "" },
  capped: { Icon: SkippedIcon, tone: "capped" },
};

/** A run's status as an icon, or the live dot while it runs, and a word. */
export function RunStatusBadge({ status }: { status: RunStatus }) {
  const ended = ENDED[status];
  if (ended) {
    const { Icon, tone } = ended;
    return (
      <span className={`runstatus ${tone}`}>
        <Icon />
        {STATUS_LABELS[status]}
      </span>
    );
  }
  return (
    <span className="runstatus live">
      <span aria-hidden="true" className="dot live-dot" />
      {STATUS_LABELS[status]}
    </span>
  );
}
