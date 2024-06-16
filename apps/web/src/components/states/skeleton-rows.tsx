/** Placeholder rows shaped like a result row. Static on purpose: no shimmer, so reduced motion needs no fallback. */
export function SkeletonRows({ count = 5, label = "Loading results" }: { count?: number; label?: string }) {
  return (
    <div role="status" aria-label={label} className="flex flex-col divide-y divide-border">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} aria-hidden="true" className="flex h-16 items-center gap-4 px-4">
          <div className="flex flex-1 flex-col gap-2">
            <div
              className="h-3.5 rounded-sm bg-surface-hover"
              style={{ width: `${40 + ((i * 17) % 30)}%` }}
            />
            <div className="h-3 w-1/3 rounded-sm bg-surface-hover" />
          </div>
          <div className="h-5 w-20 rounded-sm bg-surface-hover" />
        </div>
      ))}
    </div>
  );
}
