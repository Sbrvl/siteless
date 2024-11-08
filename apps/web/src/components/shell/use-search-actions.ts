"use client";

import { useRouter } from "next/navigation";
import type { RefObject } from "react";
import { showToast } from "@/lib/toast";
import { areaOfView, areaPlanHref, planHref, type Bbox } from "@/lib/shell-url";

/** Wider than this, a search with no place would cover too much to be one run (an area plan is ≤ 50 km). */
const TOO_WIDE = "Zoom in to a town, or name a place: “plumbers in Lisbon”.";

/**
 * Where a search goes: a named place plans that place; a trade alone plans the part of the map on
 * screen, when it is zoomed in enough to be one area.
 */
export function searchTarget(niche: string, where: string, view: Bbox | null): string | { error: string } {
  if (where) return planHref(niche, where);
  if (!view) return { error: TOO_WIDE };
  const { capped, ...area } = areaOfView(view);
  return capped ? { error: TOO_WIDE } : areaPlanHref(niche, area);
}

export function useSearchActions(view: RefObject<Bbox | null>) {
  const router = useRouter();
  const go = (niche: string, where: string) => {
    const target = searchTarget(niche, where, view.current);
    if (typeof target !== "string") return target.error;
    router.push(target);
    return null;
  };
  return {
    onSearch: ({ niche, where }: { niche: string; where: string }) => go(niche, where),
    onChip: (niche: string) => {
      const error = go(niche, "");
      if (error) showToast({ message: error });
    },
  };
}
