/** Marks screens filled with sample data rather than a real run. */
export function DemoBadge() {
  return (
    <span
      title="Sample data. Add a Serper key in Settings to run real searches."
      className="inline-flex items-center gap-1.5 rounded-sm bg-accent-soft px-1.5 py-0.5 text-caption font-medium text-accent"
    >
      <span aria-hidden="true" className="size-1.5 rounded-full bg-accent" />
      Demo data
    </span>
  );
}
