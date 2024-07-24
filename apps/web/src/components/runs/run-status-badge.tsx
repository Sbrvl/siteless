import type { RunStatus } from "@/lib/api/client";
import { AlertIcon, CheckCircleIcon, GaugeIcon, XCircleIcon } from "@/components/ui/icons";

export const STATUS_LABELS: Record<RunStatus, string> = {
  queued: "Queued",
  planning: "Planning",
  searching: "Searching",
  enriching: "Enriching",
  done: "Done",
  failed: "Failed",
  cancelled: "Cancelled",
  capped: "Capped",
};

const ENDED = {
  done: { Icon: CheckCircleIcon, className: "text-success" },
  failed: { Icon: AlertIcon, className: "text-danger" },
  cancelled: { Icon: XCircleIcon, className: "text-muted" },
  capped: { Icon: GaugeIcon, className: "text-warning" },
} as const;

/** A run's status as an icon (or the live dot while it runs) and a word. */
export function RunStatusBadge({ status }: { status: RunStatus }) {
  const label = STATUS_LABELS[status];
  if (status in ENDED) {
    const { Icon, className } = ENDED[status as keyof typeof ENDED];
    return (
      <span className={`inline-flex items-center gap-1.5 text-small font-medium ${className}`}>
        <Icon width={14} height={14} />
        {label}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 text-small font-medium text-accent">
      <span aria-hidden="true" className="live-dot size-1.5 rounded-full bg-accent" />
      {label}
    </span>
  );
}
