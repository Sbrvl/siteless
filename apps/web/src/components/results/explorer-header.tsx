"use client";

import { Pill } from "@/components/ui/pill";
import { STAGES } from "@/components/ui/status-tag";
import type { PlaceStatus } from "@/lib/api/client";
import type { components } from "@/lib/api/schema";
import { formatNumber } from "@/lib/format";

type Counts = components["schemas"]["PlaceCounts"];

type ExplorerHeaderProps = {
  counts: Counts | undefined;
  /** The viewport is the user's: "in this area"; otherwise every place found so far. */
  inView: boolean;
  status: PlaceStatus | null;
  onStatus: (status: PlaceStatus | null) => void;
};

/** "Your places": what every search found, in the part of the map on screen, by stage. */
export function ExplorerHeader({ counts, inView, status, onStatus }: ExplorerHeaderProps) {
  const none = counts?.presence.none ?? 0;
  const social = counts?.presence.social_only ?? 0;
  const total = (count: number | undefined) => (counts ? formatNumber(count ?? 0) : "–");
  // Before the first search there is nothing to count or filter.
  const blank = counts?.total === 0 && !inView;
  return (
    <>
      <div className="border-b border-border px-5 pt-1.5 pb-3">
        <h1 className="text-xl font-semibold tracking-tight text-fg">Your places</h1>
        <p className="mt-0.5 text-sm text-fg-3" aria-live="polite">
          {blank ? (
            "Every place your searches find stays on this map."
          ) : counts ? (
            <>
              <span className="font-semibold text-lead">{formatNumber(none)} without a website</span> ·{" "}
              {formatNumber(social)} social only · {inView ? "in this area" : "everywhere you searched"}
            </>
          ) : (
            "Counting the places on the map…"
          )}
        </p>
      </div>
      <div
        role="group"
        aria-label="Stage"
        hidden={blank}
        className="flex shrink-0 [scrollbar-width:none] gap-2 overflow-x-auto border-b border-border [mask-image:linear-gradient(to_right,black_calc(100%-32px),transparent)] px-4 py-2.5"
      >
        <Pill pressed={status === null} onPressedChange={() => onStatus(null)}>
          All <span className="tabular-nums opacity-80">{total(counts?.total)}</span>
        </Pill>
        {STAGES.map((stage) => (
          <Pill
            key={stage.value}
            pressed={status === stage.value}
            onPressedChange={(on) => onStatus(on ? stage.value : null)}
          >
            {stage.label}{" "}
            <span className="tabular-nums opacity-80">{total(counts?.status[stage.value])}</span>
          </Pill>
        ))}
      </div>
    </>
  );
}
