import { CalendarDays, Clock } from "lucide-react";
import { formatDay, formatFullDate } from "@/components/ui/calendar";
import { cx } from "@/components/ui/class-names";
import { dueState } from "@/lib/api/follow-ups";

/**
 * A follow-up date. Due today or overdue it is bold ink with a clock; later it is a quiet grey date.
 * Never red: red is for leads (D19).
 */
export function FollowUpChip({
  date,
  today,
  className,
}: {
  date: string;
  today: string;
  className?: string;
}) {
  const state = dueState(date, today);
  const due = state === "overdue" || state === "today";
  const text =
    state === "today" ? "Today" : state === "overdue" ? `Overdue · ${formatDay(date)}` : formatDay(date);
  const Icon = due ? Clock : CalendarDays;
  const spoken = {
    today: "Follow-up due today",
    overdue: `Follow-up overdue, was due ${formatFullDate(date)}`,
    later: `Follow-up on ${formatFullDate(date)}`,
  };
  return (
    <span
      className={cx(
        "inline-flex h-[22px] items-center gap-1 rounded-full px-2 text-xs whitespace-nowrap",
        due ? "bg-surface-3 font-semibold text-fg" : "font-medium text-fg-3",
        className,
      )}
    >
      <Icon aria-hidden="true" className="size-3.5 shrink-0" />
      <span className="sr-only">{spoken[state ?? "later"]}</span>
      <span aria-hidden="true">{text}</span>
    </span>
  );
}
