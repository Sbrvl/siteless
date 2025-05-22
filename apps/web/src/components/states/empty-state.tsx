import type { ReactNode } from "react";

type EmptyStateProps = { title: string; description: string; children?: ReactNode };

export function EmptyState({ title, description, children }: EmptyStateProps) {
  return (
    <section className="flex flex-col items-center gap-3 px-6 py-16 text-center">
      <h2 className="font-display text-title text-text">{title}</h2>
      <p className="max-w-[52ch] text-muted">{description}</p>
      {children && <div className="mt-3 flex flex-wrap justify-center gap-2">{children}</div>}
    </section>
  );
}
