"use client";

import { Coffee, Scissors, Toothbrush, Trees, House, Utensils, Wrench, Zap } from "lucide-react";
import { Chip } from "@/components/ui/chip";

/** Common trades, named as people search them. A chip searches its trade in the visible area. */
export const TRADES = [
  { niche: "plumbers", label: "Plumbers", icon: Wrench },
  { niche: "electricians", label: "Electricians", icon: Zap },
  { niche: "roofers", label: "Roofers", icon: House },
  { niche: "landscapers", label: "Landscapers", icon: Trees },
  { niche: "hair salons", label: "Hair salons", icon: Scissors },
  { niche: "restaurants", label: "Restaurants", icon: Utensils },
  { niche: "cafes", label: "Cafés", icon: Coffee },
  { niche: "dentists", label: "Dentists", icon: Toothbrush },
] as const;

type TradeChipsProps = { current: string; onSearch: (niche: string) => void };

export function TradeChips({ current, onSearch }: TradeChipsProps) {
  return (
    <nav
      aria-label="Search a trade in this area"
      // Scrolls sideways in the room left of the workspace switch, fading out at the right edge so a cut
      // chip reads as "more this way", never as a chip tucked under the switch.
      className="pointer-events-auto flex min-w-0 flex-1 [scrollbar-width:none] gap-2 overflow-x-auto [mask-image:linear-gradient(to_right,black_calc(100%-40px),transparent)] p-0.5 pr-8"
    >
      {TRADES.map(({ niche, label, icon }) => (
        <Chip
          key={niche}
          icon={icon}
          pressed={current.toLowerCase() === niche}
          onClick={() => onSearch(niche)}
        >
          {label}
        </Chip>
      ))}
    </nav>
  );
}
