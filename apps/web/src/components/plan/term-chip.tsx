import { useId, type ReactNode } from "react";

const CHIP = "inline-flex h-8 items-center rounded-full border px-3 text-small";

export function Chip({ children, lang }: { children: ReactNode; lang?: string }) {
  return (
    <li lang={lang} className={`${CHIP} border-border bg-surface text-text shadow-xs`}>
      {children}
    </li>
  );
}

/** A term or city the critic left out: struck through, with the reason on hover and on focus. */
export function DroppedChip({ text, reason }: { text: string; reason: string }) {
  const id = useId();
  return (
    <li className="group relative">
      <span
        tabIndex={0}
        aria-describedby={id}
        className={`${CHIP} cursor-help border-dashed border-border-hover text-subtle line-through decoration-1`}
      >
        {text}
      </span>
      <span
        role="tooltip"
        id={id}
        className="pointer-events-none absolute bottom-full left-0 z-10 mb-2 w-max max-w-64 rounded-md bg-text px-2.5 py-1.5 text-caption text-bg opacity-0 shadow-md transition-opacity duration-(--dur-fast) group-focus-within:opacity-100 group-hover:opacity-100"
      >
        {reason}
      </span>
    </li>
  );
}
