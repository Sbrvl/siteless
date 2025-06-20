"use client";

import { Map as MapIcon, SearchX } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect } from "react";
import { DueStrip } from "@/components/followups/due-strip";
import { useToday } from "@/components/followups/use-today";
import { Button } from "@/components/ui/button";
import { cx, focusRing } from "@/components/ui/class-names";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import type { Card, Stage } from "@/lib/api/board";
import { useMoveCards, usePipeline } from "@/lib/api/pipeline";
import { Board } from "./board";
import { refocusCard } from "./board-keys";
import { CardSkeletons } from "./board-column";
import { BulkBar } from "./bulk-bar";
import { PipelineHeader } from "./pipeline-header";
import { DEFAULT_FILTERS, useBoardParams } from "./use-board-params";
import { useSelection } from "./use-selection";

function BoardSkeleton() {
  return (
    <div
      role="status"
      aria-label="Loading the pipeline"
      className="flex min-h-0 flex-1 gap-3 overflow-hidden px-4 pt-4 md:px-5"
    >
      {Array.from({ length: 5 }, (_, index) => (
        <div
          key={index}
          className="grid w-[calc(100vw-32px)] shrink-0 content-start gap-2 md:w-72 xl:w-auto xl:flex-1"
        >
          <div className="h-9" />
          <CardSkeletons count={4 - (index % 3)} />
        </div>
      ))}
    </div>
  );
}

/** The pipeline: every place in the CRM, by stage, with a line for the follow-ups due. */
export function PipelineView() {
  const { filters, update } = useBoardParams();
  const today = useToday();
  const board = usePipeline(filters);
  const move = useMoveCards(filters);
  const { selected, toggle, clear } = useSelection(filters);
  const onMove = useCallback((card: Card, stage: Stage) => void move([card], stage), [move]);
  const moveSelected = (stage: Stage) => {
    const cards = board.data?.columns.flatMap((column) =>
      column.cards.filter((card) => selected.has(card.id)),
    );
    void move(cards ?? [], stage);
    clear();
    // The bulk bar goes away with the selection; focus goes to the first moved card.
    if (cards?.length) refocusCard(cards[0].id, stage);
  };

  useEffect(() => {
    if (selected.size === 0) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && !event.defaultPrevented && clear();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected.size, clear]);

  const total = board.data?.columns.reduce((sum, column) => sum + column.count, 0);
  const filtered = filters.q.trim() !== "" || filters.presence !== "any" || filters.listId !== null;
  const content = () => {
    if (board.isPending || !today) return <BoardSkeleton />;
    if (board.isError)
      return (
        <div className="mx-auto mt-10 w-full max-w-md px-4">
          <ErrorState
            title="Could not load the pipeline"
            fix={board.error.message}
            onRetry={() => void board.refetch()}
            retrying={board.isFetching}
          />
        </div>
      );
    if (total === 0)
      return filtered ? (
        <EmptyState
          icon={SearchX}
          title="Nothing on the board matches"
          description="Try other words, or show every place."
        >
          <Button size="sm" onClick={() => update(DEFAULT_FILTERS)}>
            Clear the filters
          </Button>
        </EmptyState>
      ) : (
        <EmptyState
          icon={MapIcon}
          title="Nothing in the CRM yet"
          description="Find places on the map and add them to the CRM; they start here as New."
        >
          <Link
            href="/"
            className={cx(
              "inline-flex h-8 items-center rounded-full bg-action px-3 text-sm font-medium text-on-action no-underline hover:bg-action-hover",
              focusRing,
            )}
          >
            Find leads
          </Link>
        </EmptyState>
      );
    return (
      <>
        <DueStrip />
        <Board
          board={board.data}
          today={today}
          selected={selected}
          loading={board.loading}
          onLoadMore={(stage) => void board.loadMore(stage)}
          onMove={onMove}
          onToggleSelect={toggle}
        />
      </>
    );
  };

  return (
    <div className="flex h-full flex-col bg-surface-2">
      <PipelineHeader filters={filters} total={total} onFilters={update} />
      <div className="flex min-h-0 flex-1 flex-col">{content()}</div>
      {selected.size > 0 && <BulkBar ids={[...selected]} onMove={moveSelected} onClear={clear} />}
    </div>
  );
}
