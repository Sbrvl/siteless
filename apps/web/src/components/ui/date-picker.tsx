"use client";

import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "./button";
import { addMonths, formatDay, formatMonth, quickPicks, todayIso, type IsoDate } from "./calendar";
import { CalendarGrid } from "./calendar-grid";
import { cx, focusRing } from "./class-names";
import { IconButton } from "./icon-button";
import { Popover, PopoverContent, PopoverTrigger } from "./popover";

type DatePickerProps = {
  /** What the date is for, e.g. "Follow-up"; part of the trigger's accessible name. */
  label: string;
  value: IsoDate | null;
  onChange: (value: IsoDate | null) => void;
  /** Defaults to the local date; pass it to make the picker deterministic. */
  today?: IsoDate;
  placeholder?: string;
};

/** A follow-up date: quick picks for the common cases, a calendar for the rest, no date library. */
export function DatePicker({
  label,
  value,
  onChange,
  today = todayIso(),
  placeholder = "Pick a date",
}: DatePickerProps) {
  const [open, setOpen] = useState(false);
  const [focused, setFocused] = useState<IsoDate>(value ?? today);
  const monthId = useId();
  const text = value ? formatDay(value) : placeholder;

  const choose = (date: IsoDate | null) => {
    onChange(date);
    setOpen(false);
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        if (next) setFocused(value ?? today);
        setOpen(next);
      }}
    >
      <PopoverTrigger asChild>
        <Button icon={CalendarDays} size="sm" aria-label={`${label}: ${text}`}>
          {text}
        </Button>
      </PopoverTrigger>
      <PopoverContent aria-label={`Choose ${label.toLowerCase()} date`} className="flex gap-3 p-2">
        <div className="flex w-32 flex-col gap-0.5 border-r border-border py-1 pr-2">
          {quickPicks(today).map((pick) => (
            <button
              key={pick.label}
              type="button"
              onClick={() => choose(pick.date)}
              className={cx(
                "flex flex-col items-start rounded-md px-2.5 py-1.5 text-left hover:bg-surface-3",
                pick.date === value && "bg-action-soft hover:bg-action-soft-hover",
                focusRing,
              )}
            >
              <span
                className={cx("text-sm font-medium", pick.date === value ? "text-action-strong" : "text-fg")}
              >
                {pick.label}
              </span>
              <span className="text-xs text-fg-3">{formatDay(pick.date)}</span>
            </button>
          ))}
          {value && (
            <button
              type="button"
              onClick={() => choose(null)}
              className={cx(
                "mt-auto rounded-md px-2.5 py-1.5 text-left text-sm font-medium text-action hover:bg-action-soft",
                focusRing,
              )}
            >
              Clear date
            </button>
          )}
        </div>
        <div>
          <div className="mb-1 flex items-center justify-between pl-2">
            <h2 id={monthId} aria-live="polite" className="text-sm font-semibold text-fg">
              {formatMonth(focused)}
            </h2>
            <div className="flex">
              <IconButton
                size="sm"
                label="Previous month"
                icon={ChevronLeft}
                onClick={() => setFocused(addMonths(focused, -1))}
              />
              <IconButton
                size="sm"
                label="Next month"
                icon={ChevronRight}
                onClick={() => setFocused(addMonths(focused, 1))}
              />
            </div>
          </div>
          <CalendarGrid
            focused={focused}
            onFocusedChange={setFocused}
            selected={value}
            onSelect={choose}
            today={today}
            min={today}
            labelledBy={monthId}
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}
