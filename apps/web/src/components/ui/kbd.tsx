import type { ReactNode } from "react";
import { cx } from "./class-names";

/** A key cap drawn in the surrounding text colour, so it reads on white, grey and blue alike. */
export function Kbd({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <kbd
      className={cx(
        "inline-flex h-5 min-w-5 items-center justify-center rounded-sm border border-current/25 px-1",
        "font-sans text-xs font-medium text-current/75 not-italic",
        className,
      )}
    >
      {children}
    </kbd>
  );
}
