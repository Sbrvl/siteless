/** Marks screens filled with recorded sample data rather than a live search. */
export function DemoBadge() {
  return (
    <span
      className="tag font-sans"
      title="No Serper key is set, so runs replay recorded searches and spend nothing."
    >
      Sample data
    </span>
  );
}
