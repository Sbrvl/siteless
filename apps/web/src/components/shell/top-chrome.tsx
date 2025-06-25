"use client";

import type { DrawTool } from "@/components/map/lead-map";
import { SearchCard } from "./search-card";
import { TopControls } from "./top-controls";
import { TradeChips } from "./trade-chips";
import type { useSearchActions } from "./use-search-actions";

type TopChromeProps = {
  mobile: boolean;
  /** The search on screen, as the box shows it. */
  text: string;
  niche: string;
  search: ReturnType<typeof useSearchActions>;
  onDraw: (tool: DrawTool | "view", niche: string) => void;
  onRuns: () => void;
};

/**
 * What floats over the map's top edge: the search card, and the trade chips and workspace switch beside it
 * on a desktop, or the switch under it on a phone. Never remounted, so typing survives any screen change.
 */
export function TopChrome({ mobile, text, niche, search, onDraw, onRuns }: TopChromeProps) {
  return (
    <>
      <div className="pointer-events-none absolute top-3 right-3 left-3 z-[35] flex flex-col gap-2 min-[761px]:right-auto min-[761px]:left-4 min-[761px]:w-[376px]">
        <SearchCard text={text} onSearch={search.onSearch} onDraw={onDraw} />
        {mobile && (
          <div className="flex justify-end">
            <TopControls onRuns={onRuns} />
          </div>
        )}
      </div>
      {!mobile && (
        <div className="pointer-events-none absolute top-3 right-4 left-[calc(var(--pane-w)+16px)] z-(--z-map-chrome) flex items-start justify-between gap-3 transition-[left] duration-(--duration-slow)">
          <TradeChips current={niche} onSearch={search.onChip} />
          <TopControls onRuns={onRuns} />
        </div>
      )}
    </>
  );
}
