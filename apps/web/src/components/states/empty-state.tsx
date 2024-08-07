import type { ReactNode } from "react";

type EmptyStateProps = { title: string; description: string; children?: ReactNode };

/** One sentence on what is missing, one on what to do, and the action. Left-aligned, no illustration. */
export function EmptyState({ title, description, children }: EmptyStateProps) {
  return (
    <section className="grid max-w-[52ch] gap-1 px-4 py-8">
      <h2 className="text-3 font-semibold">{title}</h2>
      <p className="text-fg-2">{description}</p>
      {children && <div className="mt-2 flex flex-wrap gap-2">{children}</div>}
    </section>
  );
}
