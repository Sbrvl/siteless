import { BadgeCheck, CalendarClock, Circle, CircleMinus, PhoneOutgoing, type LucideIcon } from "lucide-react";
import { cx } from "./class-names";

/** Pipeline stages in order. The API field is `status`; "stage" is the interface word (spec, PR B). */
export type Stage = "new" | "contacted" | "meeting" | "won" | "lost";

export const STAGES: readonly { value: Stage; label: string; icon: LucideIcon }[] = [
  { value: "new", label: "New", icon: Circle },
  { value: "contacted", label: "Contacted", icon: PhoneOutgoing },
  { value: "meeting", label: "Meeting", icon: CalendarClock },
  { value: "won", label: "Won", icon: BadgeCheck },
  { value: "lost", label: "Lost", icon: CircleMinus },
];

/** A grey stage tag. Stages are told apart by word and glyph, never by colour (D19). */
export function StatusTag({ stage, className }: { stage: Stage; className?: string }) {
  const { label, icon: Icon } = STAGES.find((entry) => entry.value === stage) ?? STAGES[0];
  return (
    <span
      className={cx(
        "inline-flex h-[22px] items-center gap-1 rounded-full bg-surface-3 px-2 text-xs font-semibold text-fg-2",
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-3.5" />
      {label}
    </span>
  );
}
