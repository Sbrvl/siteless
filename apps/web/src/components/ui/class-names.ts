/** Joins the truthy class names, so conditional classes read as a list. */
export function cx(...names: (string | false | null | undefined)[]): string {
  return names.filter(Boolean).join(" ");
}

/** The one focus ring: a 2 px action-blue outline, offset so it clears rounded shapes. */
export const focusRing =
  "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus";

/** The focus ring on ink surfaces (toast, progress card), where the action blue is too faint. */
export const focusRingOnInk =
  "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action-on-ink";
