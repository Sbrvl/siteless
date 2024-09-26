import { SamplePlaceCard } from "./sample-place-card";
import { SampleResults } from "./sample-results";
import { GallerySection } from "./specimen";

const MAP_BACKDROP =
  "radial-gradient(circle, var(--border-control) 1px, transparent 1.4px) 0 0 / 18px 18px, var(--surface-3)";

export function CompositionSection() {
  return (
    <GallerySection
      id="composition"
      title="Composition"
      description="The kit put together: the results panel and the place card as the map screen shows them. Red appears only where a place has no website; blue only on what can be clicked."
    >
      <div
        className="flex flex-wrap justify-center gap-8 rounded-xl border border-border p-8"
        style={{ background: MAP_BACKDROP }}
      >
        <SampleResults />
        <SamplePlaceCard />
      </div>
    </GallerySection>
  );
}
