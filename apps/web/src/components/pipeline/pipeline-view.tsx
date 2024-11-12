"use client";

import { Map as MapIcon, SearchX } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { DueStrip, useDueNow } from "@/components/followups/due-strip";
import { FollowUpsList } from "@/components/followups/follow-ups-list";
import { useToday } from "@/components/followups/use-today";
import { Button } from "@/components/ui/button";
import { cx, focusRing } from "@/components/ui/class-names";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { TabPanel, Tabs } from "@/components/ui/tabs";
import type { Card, Stage } from "@/lib/api/board";
import { useMoveCards, usePipeline } from "@/lib/api/pipeline";
import { Board } from "./board";
import { refocusCard } from "./board-keys";
import { CardSkeletons } from "./board-column";
import { BulkBar } from "./bulk-bar";
import { PipelineHeader } from "./pipeline-header";
import { useBoardParams, type BoardView } from "./use-board-params";

const focusedCardId = () => document.activeElement?.closest("[data-card]")?.getAttribute("data-card");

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

/** The pipeline: every place you are working, by stage, plus the follow-ups due. */
export function PipelineView() {
  const { filters, view, update } = useBoardParams();
  const today = useToday();
  const board = usePipeline(filters);
  const move = useMoveCards(filters);
  const due = useDueNow();
  const [selected, setSelected] = useState<ReadonlySet<number>>(new Set());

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
  const onMove = useCallback(
    (card: Card, stage: Stage) => {
      const hadFocus = focusedCardId() === String(card.id);
      void move([card], stage);
      if (hadFocus) refocusCard(card.id, stage);
    },
    [move],
  );
  const moveSelected = (stage: Stage) => {
    const cards = board.data?.columns.flatMap((column) =>
      column.cards.filter((card) => selected.has(card.id)),
    );
    void move(cards ?? [], stage);
    clear();
  };

  useEffect(() => {
    if (selected.size === 0) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && !event.defaultPrevented && clear();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [selected.size, clear]);

  const total = board.data?.columns.reduce((sum, column) => sum + column.count, 0);
  const filtered = filters.q.trim() !== "" || filters.presence !== "lead" || filters.listId !== null;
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
          <Button size="sm" onClick={() => update({ filters: { q: "", presence: "lead", listId: null } })}>
            Clear the filters
          </Button>
        </EmptyState>
      ) : (
        <EmptyState
          icon={MapIcon}
          title="No leads yet"
          description="Search an area on the map; the places without a website land here as New."
        >
          <Link
            href="/"
            className={cx(
              "inline-flex h-8 items-center rounded-full bg-action px-3 text-sm font-medium text-on-action no-underline hover:bg-action-hover",
              focusRing,
            )}
          >
            Search the map
          </Link>
        </EmptyState>
      );
    return (
      <>
        <DueStrip onReview={() => update({ view: "follow-ups" })} />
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
    <Tabs
      value={view}
      onValueChange={(value) => update({ view: value as BoardView })}
      className="flex h-full flex-col bg-surface-2"
    >
      <PipelineHeader
        filters={filters}
        view={view}
        total={total}
        dueCount={due.count}
        onFilters={(change) => update({ filters: change })}
      />
      <TabPanel value="board" className="flex min-h-0 flex-1 flex-col data-[state=inactive]:hidden">
        {content()}
      </TabPanel>
      <TabPanel value="follow-ups" className="min-h-0 flex-1 overflow-y-auto data-[state=inactive]:hidden">
        <div className="mx-auto w-full max-w-4xl px-4 py-5 md:px-5">
          <FollowUpsList />
        </div>
      </TabPanel>
      {selected.size > 0 && view === "board" && (
        <BulkBar ids={[...selected]} onMove={moveSelected} onClear={clear} />
      )}
    </Tabs>
  );
}
