"use client";

import { Sheet } from "@/components/ui/sheet";
import { PresenceLabel } from "@/components/ui/presence-label";
import { Stars } from "@/components/ui/stars";
import { SAMPLE_PLACES } from "./sample";
import { GallerySection } from "./specimen";

/** A neutral stand-in for the basemap, so the sheet is shown over something without loading tiles. */
const MAP_BACKDROP =
  "radial-gradient(circle, var(--border-control) 1px, transparent 1.4px) 0 0 / 18px 18px, var(--surface-3)";

export function SheetSection() {
  return (
    <GallerySection
      id="sheet"
      title="Sheet"
      description="On phones the panel becomes a bottom sheet with three snap points. Drag the handle, tap it to cycle, or focus it and use the arrow keys."
    >
      <div
        className="relative mx-auto h-[640px] w-[360px] overflow-hidden rounded-[28px] border-[6px] border-fg shadow-3"
        style={{ background: MAP_BACKDROP }}
      >
        <Sheet
          label="Results"
          header={
            <div className="px-5 pt-1 pb-3">
              <p className="text-lg font-semibold text-fg">Plumbers in Montreal</p>
              <p className="text-sm text-fg-3">34 leads · 8 towns</p>
            </div>
          }
        >
          <ul className="divide-y divide-border border-t border-border">
            {[...SAMPLE_PLACES, ...SAMPLE_PLACES].map((place, index) => (
              <li key={index} className="grid gap-0.5 px-5 py-3">
                <span className="text-lg font-semibold text-fg">{place.name}</span>
                <Stars rating={place.rating} reviews={place.reviews} />
                <PresenceLabel presence={place.presence} />
              </li>
            ))}
          </ul>
        </Sheet>
      </div>
    </GallerySection>
  );
}
