import type { ReactNode } from "react";

/** A CRM page's title bar: the name, a count, and the page's actions on the right. */
export function PageHeader({
  title,
  count,
  children,
}: {
  title: string;
  count?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="flex min-h-14 flex-wrap items-center gap-x-3 gap-y-2 border-b border-border bg-surface px-4 py-2.5 md:px-5">
      <h1 className="text-xl font-semibold text-fg">{title}</h1>
      {count !== undefined && <span className="text-sm text-fg-3 tabular-nums">{count}</span>}
      {children && <div className="ml-auto flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}
