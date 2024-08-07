/** Placeholder rows at the real result-row height (64 px), so nothing jumps when the leads arrive. */
export function SkeletonRows({ count = 5, label = "Loading results" }: { count?: number; label?: string }) {
  return (
    <div role="status" aria-label={label}>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} aria-hidden="true" className="flex h-16 items-center gap-4 border-b border-line px-4">
          <div className="grid flex-1 gap-2">
            <div className="skel" style={{ width: `${40 + ((i * 17) % 30)}%` }} />
            <div className="skel w-1/3" />
          </div>
          <div className="skel w-6" />
        </div>
      ))}
    </div>
  );
}
