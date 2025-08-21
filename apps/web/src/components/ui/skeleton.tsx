import { cx } from "./class-names";

/** A grey placeholder block that pulses; size it with classes to match what it stands in for. */
export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden="true" className={cx("animate-shimmer rounded-sm bg-surface-3", className)} />;
}

const WIDTHS = ["w-3/5", "w-1/2", "w-2/3", "w-[45%]", "w-[55%]"];

type SkeletonListProps = {
  count?: number;
  label?: string;
  /** A visible line above the rows, for a wait long enough to need words. */
  caption?: string;
};

/** Placeholder result rows at the real row's shape (text lines and the 84 px tile), so nothing jumps. */
export function SkeletonList({ count = 4, label = "Loading places", caption }: SkeletonListProps) {
  return (
    <div role="status" aria-label={label}>
      {caption && <p className="border-b border-border px-5 py-3 text-sm text-fg-2">{caption}</p>}
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="flex gap-3 border-b border-border px-5 py-3.5">
          <div className="grid flex-1 content-start gap-2 pt-1">
            <Skeleton className={cx("h-4", WIDTHS[index % WIDTHS.length])} />
            <Skeleton className="h-3 w-2/5" />
            <Skeleton className="h-3 w-3/4" />
            <Skeleton className="h-3 w-1/3" />
          </div>
          <Skeleton className="size-[84px] shrink-0 rounded-[10px]" />
        </div>
      ))}
    </div>
  );
}
