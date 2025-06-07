import type { ReactNode } from "react";

/** A small grey tag in a panel header: the country, "Sample data". */
export function Tag({ children, title }: { children: ReactNode; title?: string }) {
  return (
    <span title={title} className="rounded-full bg-surface-3 px-2 py-px text-xs font-semibold text-fg-2">
      {children}
    </span>
  );
}

export const SAMPLE_DATA_TITLE = "No Serper key is set, so searches replay recorded data and spend nothing.";
