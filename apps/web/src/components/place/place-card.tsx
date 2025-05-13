"use client";

import { ArrowLeft, ChevronDown, ChevronUp } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { cx } from "@/components/ui/class-names";
import { ErrorState } from "@/components/ui/error-state";
import { IconButton } from "@/components/ui/icon-button";
import { PresenceLabel } from "@/components/ui/presence-label";
import { Skeleton } from "@/components/ui/skeleton";
import { Stars } from "@/components/ui/stars";
import { Tab, TabList, TabPanel, Tabs } from "@/components/ui/tabs";
import type { Place } from "@/lib/api/client";
import { usePlace } from "@/lib/api/queries";
import { categoryLabel } from "@/components/results/category";
import { ActivityTab } from "./activity-tab";
import { PipelineSection } from "./pipeline-section";
import { PlaceOverview } from "./place-overview";
import { PitchTab } from "./pitch-tab";
import { PlacePhoto } from "./place-photo";

const DOTS = "radial-gradient(var(--border-control) 1.2px, transparent 1.3px) 0 0 / 18px 18px";

type PlaceCardProps = {
  id: number;
  /** The place as the list has it: shown at once, and its score and reasons are this run's (D9). */
  row: Place | undefined;
  position: { index: number; total: number } | null;
  onBack: () => void;
  onStep: (by: 1 | -1) => void;
};

function CardSkeleton() {
  return (
    <div role="status" aria-label="Loading the place" className="grid gap-3 px-6 py-5">
      <Skeleton className="h-6 w-3/5" />
      <Skeleton className="h-4 w-2/5" />
      <Skeleton className="h-4 w-1/3" />
    </div>
  );
}

/** The place card: hero, name, rating and presence, then Overview · Pitch · Activity. */
export function PlaceCard({ id, row, position, onBack, onStep }: PlaceCardProps) {
  const detail = usePlace(id);
  const heading = useRef<HTMLHeadingElement>(null);
  const place: Place | undefined = detail.data
    ? { ...detail.data, ...(row && { score: row.score, reasons: row.reasons, presence: row.presence }) }
    : row;

  // Focus moves to the name when a card opens or steps, so a screen reader hears the new place.
  const loaded = place !== undefined;
  useEffect(() => heading.current?.focus(), [id, loaded]);

  // The bar over the hero turns solid and shows the name once the name has scrolled under it.
  const [compact, setCompact] = useState(false);

  return (
    <section aria-label={place?.name ?? "Place"} className="relative flex h-full flex-col bg-surface">
      <div
        data-compact={compact || undefined}
        className={cx(
          "absolute inset-x-0 top-0 z-20 flex h-14 items-center gap-2 px-3 transition-colors duration-(--duration-fast)",
          compact && "border-b border-border bg-surface",
        )}
      >
        <IconButton
          label="Back to the list"
          icon={ArrowLeft}
          variant={compact ? "quiet" : "floating"}
          onClick={onBack}
        />
        <p
          aria-hidden="true"
          className={cx(
            "min-w-0 flex-1 truncate text-base font-semibold text-fg transition-opacity duration-(--duration-fast)",
            !compact && "opacity-0",
          )}
        >
          {place?.name}
        </p>
        {position && position.total > 1 && (
          <div className="flex items-center gap-1.5">
            <span className="rounded-full bg-surface px-2.5 py-1 text-xs font-medium text-fg-2 tabular-nums shadow-1">
              {position.index + 1} of {position.total}
            </span>
            <IconButton
              label="Previous place"
              shortcut="k"
              icon={ChevronUp}
              variant="floating"
              size="sm"
              onClick={() => onStep(-1)}
            />
            <IconButton
              label="Next place"
              shortcut="j"
              icon={ChevronDown}
              variant="floating"
              size="sm"
              onClick={() => onStep(1)}
            />
          </div>
        )}
      </div>
      <div
        className="min-h-0 flex-1 overflow-y-auto overscroll-contain"
        onScroll={(event) => {
          const scroller = event.currentTarget;
          // Once the hero has scrolled under the 56 px bar, the name below it goes next.
          const hero = (scroller.firstElementChild as HTMLElement | null)?.offsetHeight ?? 0;
          setCompact(scroller.scrollTop > hero - 56);
        }}
      >
        <div
          className="relative h-32 shrink-0 min-[761px]:h-44"
          style={{ background: `${DOTS}, var(--surface-3)` }}
        >
          {place && <PlacePhoto place={place} glyph={64} className="absolute inset-0 bg-transparent" />}
        </div>
        {!place && detail.isError && (
          <div className="p-4">
            <ErrorState
              title="Could not open this place"
              fix={detail.error.message}
              onRetry={() => detail.refetch()}
            />
          </div>
        )}
        {!place && !detail.isError && <CardSkeleton />}
        {place && (
          <>
            <div className="px-6 pt-4 pb-2">
              <h2
                ref={heading}
                tabIndex={-1}
                className="text-2xl font-semibold tracking-tight text-fg outline-none"
              >
                {place.name}
              </h2>
              <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-sm text-fg-3">
                <Stars rating={place.rating} reviews={place.review_count} /> · {categoryLabel(place.category)}
              </p>
              <PresenceLabel presence={place.presence} className="mt-1.5" />
            </div>
            <Tabs defaultValue="overview">
              {/* The tabs stay reachable under the compact bar however far the tab is scrolled. */}
              <TabList aria-label="Place details" className="sticky top-14 z-10 bg-surface">
                <Tab value="overview">Overview</Tab>
                <Tab value="pitch">Pitch</Tab>
                <Tab value="activity">Activity</Tab>
              </TabList>
              <TabPanel value="overview">
                <PlaceOverview place={place} />
                <PipelineSection key={place.id} place={place} />
              </TabPanel>
              <TabPanel value="pitch">
                <PitchTab place={place} />
              </TabPanel>
              <TabPanel value="activity">
                <ActivityTab placeId={place.id} />
              </TabPanel>
            </Tabs>
          </>
        )}
      </div>
    </section>
  );
}
