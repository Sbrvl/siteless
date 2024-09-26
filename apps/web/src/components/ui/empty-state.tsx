import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cx } from "./class-names";

type EmptyStateProps = {
  icon?: LucideIcon;
  title: string;
  /** What is missing and what to do about it, in a sentence or two. */
  description: ReactNode;
  /** The actions that fill the space, e.g. a "Search this area" button. */
  children?: ReactNode;
  className?: string;
};

/** A designed empty screen: a neutral glyph, the title, one helpful line, and the way forward. */
export function EmptyState({ icon: Icon, title, description, children, className }: EmptyStateProps) {
  return (
    <section className={cx("flex flex-col items-center px-6 py-10 text-center", className)}>
      {Icon && (
        <span
          aria-hidden="true"
          className="mb-4 grid size-12 place-items-center rounded-full bg-surface-3 text-fg-2"
        >
          <Icon className="size-6" />
        </span>
      )}
      <h2 className="text-lg font-semibold text-fg">{title}</h2>
      <div className="mt-1 max-w-[40ch] text-base text-fg-2">{description}</div>
      {children && <div className="mt-4 flex flex-wrap justify-center gap-2">{children}</div>}
    </section>
  );
}
