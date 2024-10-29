import type { HTMLAttributes, ReactNode } from "react";
import { cx } from "./class-names";

type CardProps = HTMLAttributes<HTMLElement> & {
  as?: "div" | "section" | "article" | "li";
  /** Floating over the map: the soft shadow instead of the hairline. */
  elevated?: boolean;
};

/** A 12 px-radius surface: hairline on a panel, soft shadow over the map. */
export function Card({ as: Element = "div", elevated = false, className, ...props }: CardProps) {
  return (
    <Element
      className={cx("rounded-lg bg-surface", elevated ? "shadow-2" : "border border-border", className)}
      {...props}
    />
  );
}

type PanelProps = HTMLAttributes<HTMLElement> & { label: string };

/** The left panel beside the map: full height, 408 px, one soft edge shadow. */
export function Panel({ label, className, ...props }: PanelProps) {
  return (
    <aside
      aria-label={label}
      className={cx("flex h-full w-(--panel-width) max-w-full flex-col bg-surface shadow-panel", className)}
      {...props}
    />
  );
}

type PanelSectionProps = { title?: string; action?: ReactNode; children: ReactNode; className?: string };

/** A titled band of the panel, separated by a hairline, as on the place card. */
export function PanelSection({ title, action, children, className }: PanelSectionProps) {
  return (
    <section className={cx("border-b border-border px-6 py-4", className)}>
      {(title || action) && (
        <div className="mb-2.5 flex items-center justify-between gap-2">
          {title && <h3 className="text-lg font-semibold text-fg">{title}</h3>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}
