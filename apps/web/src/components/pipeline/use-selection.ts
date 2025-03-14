"use client";

import { useCallback, useState } from "react";
import type { Card } from "@/lib/api/board";
import type { BoardFilters } from "@/lib/api/pipeline";

/**
 * The cards picked for a bulk action. A filter change empties it, so the bulk bar never counts or
 * moves places the board no longer shows.
 */
export function useSelection(filters: BoardFilters) {
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());
  const key = JSON.stringify(filters);
  const [shownFor, setShownFor] = useState(key);
  if (shownFor !== key) {
    setShownFor(key);
    setSelected(new Set());
  }
  const clear = useCallback(() => setSelected(new Set()), []);
  const toggle = useCallback(
    (card: Card) =>
      setSelected((current) => {
        const next = new Set(current);
        if (!next.delete(card.id)) next.add(card.id);
        return next;
      }),
    [],
  );
  return { selected, toggle, clear };
}
