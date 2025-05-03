"use client";

import { useRouter } from "next/navigation";
import { useCallback, useState, type RefObject } from "react";
import type { DrawnArea, DrawTool } from "@/components/map/lead-map";
import { areaOfView, areaPlanHref, type Area, type Bbox } from "@/lib/shell-url";

/** An area plan takes 0.5 to 50 km, to a tenth; a quick drag can draw less. */
export const planCircle = ({ lat, lng, radius_km }: DrawnArea): Area => ({
  lat,
  lng,
  radius_km: Math.min(50, Math.max(0.5, Math.round(radius_km * 10) / 10)),
});

/**
 * Searching by area: "Search this area" once the user moves the map away from a search, and drawing
 * a circle or a shape for a trade. Both plan first (D22); nothing is spent until Start run.
 */
export function useAreaSearch(
  searchKey: string,
  { view, onMoveEnd }: { view: RefObject<Bbox | null>; onMoveEnd: (bbox: Bbox, byUser: boolean) => void },
) {
  const router = useRouter();
  const [drawing, setDrawing] = useState<{ tool: DrawTool; niche: string } | null>(null);
  // The search the user moved the map away from; a new search hides the pill again.
  const [movedFrom, setMovedFrom] = useState<string | null>(null);

  const niche = drawing?.niche;
  const onDrawn = useCallback(
    (area: DrawnArea) => {
      setDrawing(null);
      if (niche) router.push(areaPlanHref(niche, planCircle(area), area.shape ?? null));
    },
    [niche, router],
  );
  const onDrawCancel = useCallback(() => setDrawing(null), []);

  return {
    drawing: drawing?.tool ?? null,
    moved: movedFrom === searchKey,
    /** The viewport's own move handler, noting when the user moves the map away from the search. */
    onMoveEnd: (bbox: Bbox, byUser: boolean) => {
      onMoveEnd(bbox, byUser);
      if (byUser) setMovedFrom(searchKey);
    },
    draw: (tool: DrawTool, trade: string) => setDrawing({ tool, niche: trade }),
    onDrawn,
    onDrawCancel,
    /** Plans the trade in the visible map: the circle that fits it, at most 50 km across the middle. */
    searchHere: (trade: string) => {
      if (!view.current) return;
      const { lat, lng, radius_km } = areaOfView(view.current);
      router.push(areaPlanHref(trade, { lat, lng, radius_km }));
    },
  };
}
