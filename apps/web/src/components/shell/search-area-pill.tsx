"use client";

import { Search } from "lucide-react";
import { cx, focusRing } from "@/components/ui/class-names";

/**
 * "Search this area", top centre over the map once the user has moved it away from a search. It
 * fades in and out (no motion under prefers-reduced-motion) and only plans; Start run spends.
 */
export function SearchAreaPill({ shown, onSearch }: { shown: boolean; onSearch: () => void }) {
  return (
    <div
      inert={!shown}
      className={cx(
        "absolute top-[72px] left-[calc(var(--pane-w)+(100%-var(--pane-w))/2)] z-(--z-map-chrome) -translate-x-1/2 max-[760px]:top-[184px]",
        "transition-[opacity,translate] duration-(--duration-base) ease-out",
        shown ? "translate-y-0 opacity-100" : "pointer-events-none -translate-y-2 opacity-0",
      )}
    >
      <button
        type="button"
        onClick={onSearch}
        className={cx(
          "flex h-10 items-center gap-1.5 rounded-full bg-surface px-4 text-base font-semibold text-action shadow-2",
          "hover:bg-action-soft",
          focusRing,
        )}
      >
        <Search aria-hidden="true" className="size-4" />
        Search this area
      </button>
    </div>
  );
}
