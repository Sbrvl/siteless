"use client";

import { useDroppable } from "@dnd-kit/core";
import { useEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { cx } from "@/components/ui/class-names";
import { Skeleton } from "@/components/ui/skeleton";
import { STAGES } from "@/components/ui/status-tag";
import type { BoardColumn as Column, Card } from "@/lib/api/board";
import { PAGE } from "@/lib/api/pipeline";
import { BoardCard, type CardActions } from "./board-card";

type BoardColumnProps = CardActions & {
  column: Column;
  today: string;
  selected: ReadonlySet<number>;
  loading: boolean;
  onLoadMore: () => void;
};

const EMPTY: Record<Column["status"], string> = {
  new: "No new places here.",
  contacted: "Nobody contacted yet.",
  meeting: "No meetings yet.",
  won: "Nothing won yet.",
  lost: "Nothing lost.",
};

/** Placeholder cards at the real card's shape. */
export function CardSkeletons({ count = 3 }: { count?: number }) {
  return Array.from({ length: count }, (_, index) => (
    <div key={index} aria-hidden="true" className="grid gap-2 rounded-lg border border-border bg-surface p-3">
      <Skeleton className={cx("h-4", index % 2 ? "w-1/2" : "w-2/3")} />
      <Skeleton className="h-3 w-2/5" />
      <Skeleton className="h-3 w-3/4" />
    </div>
  ));
}

/** Calls `onVisible` when the element scrolls into its scrolling column. */
function useWhenVisible(onVisible: () => void, active: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const callback = useRef(onVisible);
  useEffect(() => {
    callback.current = onVisible;
  });
  useEffect(() => {
    const element = ref.current;
    if (!element || !active) return;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && callback.current(), {
      root: element.closest("[data-column-body]"),
      rootMargin: "200px",
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, [active]);
  return ref;
}

/** One stage: a neutral header with its count, its cards, and the next page as you scroll. */
export function BoardColumn({ column, today, selected, loading, onLoadMore, ...actions }: BoardColumnProps) {
  const { setNodeRef, isOver, active } = useDroppable({ id: column.status });
  const stage = STAGES.find((entry) => entry.value === column.status)!;
  const headingId = `column-${column.status}`;
  const more = column.next_cursor !== null;
  const sentinel = useWhenVisible(onLoadMore, more && !loading);
  const from = (active?.data.current?.card as Card | undefined)?.status;
  const target = active && from !== column.status;
  const left = column.count - column.cards.length;

  return (
    <section
      ref={setNodeRef}
      data-column={column.status}
      aria-labelledby={headingId}
      className={cx(
        "flex min-h-0 w-[calc(100vw-32px)] shrink-0 snap-center flex-col rounded-xl md:w-72 xl:w-auto xl:min-w-0 xl:flex-1",
        "transition-colors duration-(--duration-fast) ease-out",
        target &&
          (isOver ? "bg-surface-4/70 outline-2 outline-border-control outline-dashed" : "bg-surface-3/60"),
      )}
    >
      <h2 id={headingId} className="flex items-center gap-2 px-3 pt-3 pb-2 text-sm font-semibold text-fg-2">
        <stage.icon aria-hidden="true" className="size-4" />
        {stage.label}
        <span className="ml-auto font-medium text-fg-3 tabular-nums" aria-label={`${column.count} places`}>
          {column.count}
        </span>
      </h2>
      <div
        data-column-body
        className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)] content-start gap-2 overflow-y-auto px-2 pb-3"
      >
        {column.cards.length === 0 && (
          <p className="rounded-lg border border-dashed border-border-control px-3 py-6 text-center text-sm text-fg-3">
            {EMPTY[column.status]}
            <span className="block text-xs">
              Drag a card here or press {STAGES.indexOf(stage) + 1} on one.
            </span>
          </p>
        )}
        {column.cards.map((card) => (
          <BoardCard
            key={card.id}
            card={card}
            today={today}
            selected={selected.has(card.id)}
            selecting={selected.size > 0}
            {...actions}
          />
        ))}
        {more && (
          <div ref={sentinel} className="grid gap-2">
            {loading ? (
              <>
                <CardSkeletons count={2} />
                <span role="status" className="sr-only">
                  Loading more {stage.label} places
                </span>
              </>
            ) : (
              <Button size="sm" variant="quiet" onClick={onLoadMore}>
                Show {Math.min(left, PAGE)} more of {left}
              </Button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}
