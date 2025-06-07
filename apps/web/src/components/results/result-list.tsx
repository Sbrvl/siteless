"use client";

import { useVirtualizer } from "@tanstack/react-virtual";
import { useEffect, useRef, type ReactNode } from "react";
import { cx } from "@/components/ui/class-names";
import { ErrorState } from "@/components/ui/error-state";
import { SkeletonList } from "@/components/ui/skeleton";
import type { Place } from "@/lib/api/client";
import { ResultRow } from "./result-row";

/** A row with three lines and the action buttons; rows measure themselves after they render. */
const ROW_ESTIMATE = 150;

export type ResultListProps = {
  label: string;
  places: readonly Place[];
  loading: boolean;
  error?: { message: string; retry: () => void; retrying: boolean };
  /** What to show when nothing matches: a designed empty state. */
  empty: ReactNode;
  /** The keyboard cursor or the open place. */
  activeId: number | null;
  /** The place whose pin is hovered on the map. */
  hoveredId: number | null;
  picked: ReadonlySet<number>;
  selecting: boolean;
  onPick: (id: number, picked: boolean) => void;
  onOpen: (id: number) => void;
  onHover: (id: number | null) => void;
  /** The bulk bar floats over the end of the list: the last row must scroll out from under it. */
  barShown: boolean;
};

/**
 * The results, virtualised so a run of thousands scrolls smoothly. The keyboard cursor scrolls
 * into view; the list keeps its scroll position while a place card covers it.
 */
export function ResultList(props: ResultListProps) {
  const { places, activeId, hoveredId } = props;
  const scroller = useRef<HTMLDivElement>(null);
  // The compiler skips this component; TanStack Virtual's functions change identity on purpose.
  // eslint-disable-next-line react-hooks/incompatible-library
  const virtualizer = useVirtualizer({
    count: places.length,
    getScrollElement: () => scroller.current,
    estimateSize: () => ROW_ESTIMATE,
    getItemKey: (index) => places[index].id,
    overscan: 6,
  });

  // The cursor scrolls into view, and so does the row of a pin hovered on the map.
  const shownId = activeId ?? hoveredId;
  const activeIndex = shownId === null ? -1 : places.findIndex((place) => place.id === shownId);
  useEffect(() => {
    if (activeIndex >= 0) virtualizer.scrollToIndex(activeIndex, { align: "auto" });
  }, [activeIndex, virtualizer]);

  let body: ReactNode;
  if (props.error && places.length === 0) {
    body = (
      <div className="p-4">
        <ErrorState
          title="Could not load the places"
          fix={props.error.message}
          onRetry={props.error.retry}
          retrying={props.error.retrying}
        />
      </div>
    );
  } else if (props.loading && places.length === 0) {
    body = <SkeletonList count={5} />;
  } else if (places.length === 0) {
    body = props.empty;
  } else {
    body = (
      <ul aria-label={props.label} className="relative" style={{ height: virtualizer.getTotalSize() }}>
        {virtualizer.getVirtualItems().map((item) => {
          const place = places[item.index];
          return (
            <ResultRow
              key={item.key}
              ref={virtualizer.measureElement}
              index={item.index}
              style={{ transform: `translateY(${item.start}px)` }}
              place={place}
              active={place.id === activeId}
              hovered={place.id === hoveredId}
              selecting={props.selecting}
              picked={props.picked.has(place.id)}
              onPick={(picked) => props.onPick(place.id, picked)}
              onOpen={() => props.onOpen(place.id)}
              onHover={(hovered) => props.onHover(hovered ? place.id : null)}
            />
          );
        })}
      </ul>
    );
  }
  return (
    <div
      ref={scroller}
      className={cx("min-h-0 flex-1 overflow-y-auto overscroll-contain", props.barShown && "pb-20")}
    >
      {body}
    </div>
  );
}
