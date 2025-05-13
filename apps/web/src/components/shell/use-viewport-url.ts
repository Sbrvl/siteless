"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Bbox } from "@/components/map/lead-map";
import { bboxParam } from "@/lib/shell-url";
import type { Navigate } from "./use-map-selection";

/**
 * The map's viewport in the URL: where the camera starts, the view it last settled on (for searches
 * in "this area"), and the user's moves written back as `bbox`, once per burst of moves.
 */
export function useViewportUrl(bbox: Bbox | null, navigate: Navigate) {
  const [initialBounds] = useState(() => bbox ?? undefined);
  const view = useRef<Bbox | null>(bbox);
  const moveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  // A move that lands after leaving the map must not pull the user back to it.
  useEffect(() => () => clearTimeout(moveTimer.current), []);

  const onMoveEnd = useCallback(
    (settled: Bbox, byUser: boolean) => {
      view.current = settled;
      if (!byUser) return;
      clearTimeout(moveTimer.current);
      moveTimer.current = setTimeout(() => navigate({ bbox: bboxParam(settled) }, "replace"), 250);
    },
    [navigate],
  );
  return { initialBounds, view, onMoveEnd };
}
