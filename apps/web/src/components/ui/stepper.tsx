"use client";

import { cx, focusRing } from "./class-names";
import { isTabStop, radioKeyDown } from "./roving";

export type Step<T extends string> = { value: T; label: string };

type StepperProps<T extends string> = {
  label: string;
  steps: readonly Step<T>[];
  value: T;
  onValueChange: (value: T) => void;
};

/**
 * The pipeline stage control on the place card. A radio group: one stage at a time, arrows move.
 * The current stage is filled in ink, not a colour: stage is never colour-coded (D19).
 */
export function Stepper<T extends string>({ label, steps, value, onValueChange }: StepperProps<T>) {
  const values = steps.map((step) => step.value);
  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={radioKeyDown(values, value, onValueChange)}
      className="flex w-full gap-1.5"
    >
      {steps.map((step) => {
        const checked = step.value === value;
        return (
          <button
            key={step.value}
            type="button"
            role="radio"
            aria-checked={checked}
            tabIndex={isTabStop(values, value, step.value) ? 0 : -1}
            data-value={step.value}
            onClick={() => onValueChange(step.value)}
            className={cx(
              "h-9 min-w-0 flex-auto truncate rounded-md border px-2 text-sm font-semibold",
              "transition-colors duration-(--duration-fast) ease-out",
              checked
                ? "border-ink bg-ink text-on-ink"
                : "border-border-control bg-surface text-fg-2 hover:bg-surface-2 hover:text-fg",
              focusRing,
            )}
          >
            {step.label}
          </button>
        );
      })}
    </div>
  );
}
