"use client";

import { Button } from "@/components/ui/button";
import { Stepper } from "@/components/ui/stepper";
import type { Area, Shape } from "@/lib/shell-url";

const RADII = [1, 2, 5, 10, 25, 50];

/** The radius choices, with the area's own radius among them when it was drawn freehand. */
export const radiusSteps = (radius: number) =>
  [...new Set([...RADII, radius])]
    .sort((a, b) => a - b)
    .map((km) => ({ value: String(km), label: String(km) }));

type AreaControlsProps = {
  area: Area;
  shape: Shape | null;
  onRadius: (radius_km: number) => void;
  onRedraw: () => void;
  onClear: () => void;
};

/**
 * The area an area plan searches, and how to change it without a mouse: a radius for a circle (also
 * the keyboard's way to size "Search the visible map"), Redraw, and Clear.
 */
export function AreaControls({ area, shape, onRadius, onRedraw, onClear }: AreaControlsProps) {
  return (
    <section aria-label="Search area" className="border-b border-border px-5 py-3">
      <header className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-medium text-fg-3">
          {shape ? `Drawn shape · ${shape.length} corners` : "Circle on the map"}
        </h2>
        <div className="flex gap-1">
          <Button size="sm" variant="quiet" onClick={onRedraw}>
            Redraw
          </Button>
          <Button size="sm" variant="quiet" onClick={onClear}>
            Clear
          </Button>
        </div>
      </header>
      {shape ? (
        <p className="mt-1 text-sm text-fg-2">
          Searches the {area.radius_km} km circle around the shape and keeps the places inside it.
        </p>
      ) : (
        <div className="mt-2 flex items-center gap-2">
          <Stepper
            label="Radius in km"
            steps={radiusSteps(area.radius_km)}
            value={String(area.radius_km)}
            onValueChange={(value) => onRadius(Number(value))}
          />
          <span aria-hidden="true" className="shrink-0 text-sm text-fg-3">
            km
          </span>
        </div>
      )}
    </section>
  );
}
