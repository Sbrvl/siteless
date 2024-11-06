"use client";

import { ArrowLeft, ChevronDown, ChevronUp, MessageSquareText } from "lucide-react";
import { useEffect, useRef } from "react";
import { EmptyState } from "@/components/ui/empty-state";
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
import { PlacePhoto } from "./place-photo";

const DOTS = "radial-gradient(var(--border-control) 1.2px, transparent 1.3px) 0 0 / 18px 18px";

type PlaceCardProps = {
  id: number;
  /** The place as the list has it: shown at once, and its score and reasons are this run's (D9). */
  row: Place | undefined;
  position: { index: number; total: number } | null;
  onBack: () => void;
  onStep: (by: 1 | -1) => void;
  onSave: () => void;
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
export function PlaceCard({ id, row, position, onBack, onStep, onSave }: PlaceCardProps) {
  const detail = usePlace(id);
  const heading = useRef<HTMLHeadingElement>(null);
  const place: Place | undefined = detail.data
    ? { ...detail.data, ...(row && { score: row.score, reasons: row.reasons, presence: row.presence }) }
    : row;

  // Focus moves to the name when a card opens or steps, so a screen reader hears the new place.
  const loaded = place !== undefined;
  useEffect(() => heading.current?.focus(), [id, loaded]);

  return (
    <section aria-label={place?.name ?? "Place"} className="flex h-full flex-col bg-surface">
      <div className="relative h-44 shrink-0" style={{ background: `${DOTS}, var(--surface-3)` }}>
        {place && <PlacePhoto place={place} glyph={64} className="absolute inset-0 bg-transparent" />}
        <IconButton
          label="Back to the list"
          icon={ArrowLeft}
          variant="floating"
          className="absolute top-3 left-3"
          onClick={onBack}
        />
        {position && position.total > 1 && (
          <div className="absolute top-3 right-3 flex items-center gap-1.5">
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
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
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
              <TabList aria-label="Place details">
                <Tab value="overview">Overview</Tab>
                <Tab value="pitch">Pitch</Tab>
                <Tab value="activity">Activity</Tab>
              </TabList>
              <TabPanel value="overview">
                <PlaceOverview place={place} onSave={onSave} />
                <PipelineSection key={place.id} place={place} />
              </TabPanel>
              <TabPanel value="pitch">
                <EmptyState
                  icon={MessageSquareText}
                  title="Pitches arrive in a later version"
                  description="A drafted email and call script for this place, from its own facts, will appear here."
                />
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
