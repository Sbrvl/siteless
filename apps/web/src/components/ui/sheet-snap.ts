export type Snap = "peek" | "half" | "full";

export const SNAPS: readonly Snap[] = ["peek", "half", "full"];

const PEEK = 120;
const TOP_GAP = 56;
/** A release faster than this (px per ms) moves one snap in its direction whatever the distance. */
const FLING = 0.5;

/** Visible sheet height at each snap, for a container of the given height. */
export function snapHeights(container: number): Record<Snap, number> {
  const full = Math.max(PEEK, container - TOP_GAP);
  return { peek: Math.min(PEEK, full), half: Math.round(container / 2), full };
}

/** Where a drag ends: a fling moves one step from where it started, a slow release takes the nearest. */
export function releaseSnap(
  start: Snap,
  height: number,
  velocity: number,
  heights: Record<Snap, number>,
): Snap {
  if (Math.abs(velocity) > FLING) return stepSnap(start, velocity > 0 ? 1 : -1);
  return SNAPS.reduce((best, snap) =>
    Math.abs(heights[snap] - height) < Math.abs(heights[best] - height) ? snap : best,
  );
}

/** One snap up (+1) or down (-1), stopping at the ends. */
export function stepSnap(snap: Snap, direction: 1 | -1): Snap {
  const index = Math.min(SNAPS.length - 1, Math.max(0, SNAPS.indexOf(snap) + direction));
  return SNAPS[index];
}
