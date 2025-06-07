"use client";

import { useEffect, useRef, type KeyboardEvent } from "react";
import {
  addDays,
  addMonths,
  formatFullDate,
  monthGrid,
  sameMonth,
  weekday,
  weekdayNames,
  type IsoDate,
} from "./calendar";
import { cx, focusRing } from "./class-names";

type CalendarGridProps = {
  /** The day with the roving tab stop; its month is the month shown. */
  focused: IsoDate;
  onFocusedChange: (date: IsoDate) => void;
  selected: IsoDate | null;
  onSelect: (date: IsoDate) => void;
  today: IsoDate;
  /** Days before this cannot be picked. */
  min?: IsoDate;
  labelledBy: string;
};

/** The date a grid key press moves to (WAI-ARIA date picker pattern), or null. */
export function gridTarget(date: IsoDate, key: string, shift: boolean): IsoDate | null {
  switch (key) {
    case "ArrowLeft":
      return addDays(date, -1);
    case "ArrowRight":
      return addDays(date, 1);
    case "ArrowUp":
      return addDays(date, -7);
    case "ArrowDown":
      return addDays(date, 7);
    case "Home":
      return addDays(date, -weekday(date));
    case "End":
      return addDays(date, 6 - weekday(date));
    case "PageUp":
      return addMonths(date, shift ? -12 : -1);
    case "PageDown":
      return addMonths(date, shift ? 12 : 1);
    default:
      return null;
  }
}

/** A month as an ARIA grid: one tab stop, arrows move by day and week, Page keys by month. */
export function CalendarGrid({
  focused,
  onFocusedChange,
  selected,
  onSelect,
  today,
  min,
  labelledBy,
}: CalendarGridProps) {
  const grid = useRef<HTMLTableElement>(null);
  const keyboardMoved = useRef(false);

  useEffect(() => {
    if (!keyboardMoved.current) return;
    keyboardMoved.current = false;
    grid.current?.querySelector<HTMLButtonElement>(`[data-date="${focused}"]`)?.focus();
  }, [focused]);

  const onKeyDown = (event: KeyboardEvent<HTMLTableElement>) => {
    const target = gridTarget(focused, event.key, event.shiftKey);
    if (!target) return;
    event.preventDefault();
    keyboardMoved.current = true;
    onFocusedChange(target);
  };

  return (
    <table
      ref={grid}
      role="grid"
      aria-labelledby={labelledBy}
      onKeyDown={onKeyDown}
      className="border-collapse"
    >
      <thead>
        <tr>
          {weekdayNames().map((name) => (
            <th key={name} scope="col" abbr={name} className="size-9 text-xs font-medium text-fg-3">
              {name.slice(0, 2)}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {monthGrid(focused).map((week) => (
          <tr key={week[0]}>
            {week.map((date) => {
              const isSelected = date === selected;
              const disabled = min !== undefined && date < min;
              return (
                <td key={date} role="gridcell" aria-selected={isSelected} className="p-0">
                  <button
                    type="button"
                    data-date={date}
                    tabIndex={date === focused ? 0 : -1}
                    aria-disabled={disabled || undefined}
                    aria-label={formatFullDate(date)}
                    aria-current={date === today ? "date" : undefined}
                    onClick={() => !disabled && onSelect(date)}
                    className={cx(
                      "grid size-9 place-items-center rounded-full text-sm tabular-nums transition-colors duration-(--duration-fast)",
                      isSelected
                        ? "bg-action font-semibold text-on-action"
                        : sameMonth(date, focused)
                          ? "text-fg hover:bg-surface-3"
                          : "text-fg-3 hover:bg-surface-3",
                      date === today &&
                        !isSelected &&
                        "font-semibold text-action ring-1 ring-action ring-inset",
                      "aria-disabled:cursor-not-allowed aria-disabled:text-fg-disabled aria-disabled:hover:bg-transparent",
                      focusRing,
                    )}
                  >
                    {Number(date.slice(8))}
                  </button>
                </td>
              );
            })}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
