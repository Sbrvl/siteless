"use client";

import type { LucideIcon } from "lucide-react";
import { cx, focusRing } from "./class-names";
import { isTabStop, radioKeyDown } from "./roving";

export type SegmentedOption<T extends string> = { value: T; label: string; icon?: LucideIcon };

type SegmentedProps<T extends string> = {
  /** Names the group for screen readers, e.g. "View". */
  label: string;
  options: readonly SegmentedOption<T>[];
  value: T;
  onValueChange: (value: T) => void;
};

/** The floating view switch (Map · Pipeline · Lists): a radio group, arrows move and select. */
export function Segmented<T extends string>({ label, options, value, onValueChange }: SegmentedProps<T>) {
  const values = options.map((option) => option.value);
  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={radioKeyDown(values, value, onValueChange)}
      className="inline-flex rounded-full bg-surface p-[3px] shadow-2"
    >
      {options.map(({ value: optionValue, label: optionLabel, icon: Icon }) => {
        const checked = optionValue === value;
        return (
          <button
            key={optionValue}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={isTabStop(values, value, optionValue) ? 0 : -1}
            data-value={optionValue}
            onClick={() => onValueChange(optionValue)}
            className={cx(
              "inline-flex h-[34px] items-center gap-1.5 rounded-full px-3.5 text-sm font-semibold",
              "transition-colors duration-(--duration-fast) ease-out [&_svg]:size-[18px]",
              checked ? "bg-action-soft text-action-strong" : "text-fg-2 hover:bg-surface-3 hover:text-fg",
              focusRing,
            )}
          >
            {Icon && <Icon aria-hidden="true" />}
            {optionLabel}
          </button>
        );
      })}
    </div>
  );
}
