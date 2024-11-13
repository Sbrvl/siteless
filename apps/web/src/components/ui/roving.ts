import type { KeyboardEvent } from "react";

const NEXT = new Set(["ArrowRight", "ArrowDown"]);
const PREVIOUS = new Set(["ArrowLeft", "ArrowUp"]);

/** The value a radio-group key press moves to: arrows wrap, Home and End jump; null for other keys. */
export function rovingTarget<T>(values: readonly T[], current: T, key: string): T | null {
  const index = values.indexOf(current);
  if (NEXT.has(key)) return values[(index + 1) % values.length];
  if (PREVIOUS.has(key))
    return values[index === -1 ? values.length - 1 : (index - 1 + values.length) % values.length];
  if (key === "Home") return values[0];
  if (key === "End") return values[values.length - 1];
  return null;
}

/** The radio that takes the tab stop: the checked one, or the first when none is (WAI-ARIA radio). */
export function isTabStop<T>(values: readonly T[], current: T, value: T): boolean {
  return values.includes(current) ? value === current : value === values[0];
}

/**
 * Key handling for a radio group (WAI-ARIA radio pattern): moving selects, and focus follows the
 * selection. Each radio carries data-value so the handler can focus the new one.
 */
export function radioKeyDown<T extends string>(
  values: readonly T[],
  current: T,
  onChange: (value: T) => void,
) {
  return (event: KeyboardEvent<HTMLElement>) => {
    const target = rovingTarget(values, current, event.key);
    if (target === null) return;
    event.preventDefault();
    onChange(target);
    event.currentTarget.querySelector<HTMLElement>(`[data-value="${target}"]`)?.focus();
  };
}
