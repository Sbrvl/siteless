"use client";

import {
  DndContext,
  DragOverlay,
  MouseSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { useRef, useState } from "react";
import { Segmented } from "@/components/ui/segmented";
import { STAGES } from "@/components/ui/status-tag";
import type { Board as BoardData, Card, Stage } from "@/lib/api/board";
import { STAGE_WORDS } from "@/lib/api/pipeline";
import { BOARD_ANNOUNCEMENTS } from "./board-announcements";
import { CardFace, type CardActions } from "./board-card";
import { refocusCard } from "./board-keys";
import { BoardColumn } from "./board-column";

type BoardProps = CardActions & {
  board: BoardData;
  today: string;
  selected: ReadonlySet<number>;
  loading: ReadonlySet<Stage>;
  onLoadMore: (stage: Stage) => void;
};

const ANNOUNCE = {
  draggable: "Drag the card to another column, or focus it and press 1 to 5 to move it.",
};

/**
 * Five neutral columns. On a phone they become a row you swipe through one at a time, with the
 * stage switch on top showing (and choosing) the column in view.
 */
export function Board({ board, today, selected, loading, onLoadMore, onMove, onToggleSelect }: BoardProps) {
  const [dragged, setDragged] = useState<Card | null>(null);
  const [inView, setInView] = useState<Stage>("new");
  const row = useRef<HTMLDivElement>(null);
  // A short press-and-hold starts a drag on touch, so a swipe still scrolls the columns.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 220, tolerance: 8 } }),
  );

  // Keys and the Move to menu leave focus on the card, so it follows the card to its new column.
  const moveAndFollow = (card: Card, stage: Stage) => {
    onMove(card, stage);
    refocusCard(card.id, stage);
  };

  const onDragStart = ({ active }: DragStartEvent) => setDragged((active.data.current?.card as Card) ?? null);
  const onDragEnd = ({ active, over }: DragEndEvent) => {
    setDragged(null);
    const card = active.data.current?.card as Card | undefined;
    if (card && over && over.id !== card.status) onMove(card, over.id as Stage);
  };

  const showColumn = (stage: Stage) => {
    setInView(stage);
    row.current
      ?.querySelector(`[data-column="${stage}"]`)
      ?.scrollIntoView({ inline: "center", block: "nearest" });
  };
  const onScroll = () => {
    const element = row.current;
    if (!element || element.scrollWidth <= element.clientWidth) return;
    const index = Math.round(element.scrollLeft / (element.scrollWidth / STAGES.length));
    setInView(STAGES[Math.min(STAGES.length - 1, index)].value);
  };

  return (
    <DndContext
      sensors={sensors}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={() => setDragged(null)}
      accessibility={{ screenReaderInstructions: ANNOUNCE, announcements: BOARD_ANNOUNCEMENTS }}
    >
      {/* Labels only, tighter, so the five stages fit a phone; each column shows its count. */}
      <div className="flex justify-center px-4 pt-3 pb-1 md:hidden [&_[role=radio]]:px-2.5">
        <Segmented
          label="Stage in view"
          value={inView}
          onValueChange={showColumn}
          options={board.columns.map((column) => ({
            value: column.status,
            label: STAGE_WORDS[column.status],
          }))}
        />
      </div>
      <div
        ref={row}
        onScroll={onScroll}
        className="flex min-h-0 flex-1 snap-x snap-mandatory gap-3 overflow-x-auto px-4 pt-2 pb-4 md:snap-none md:px-5 md:pt-4"
      >
        {board.columns.map((column) => (
          <BoardColumn
            key={column.status}
            column={column}
            today={today}
            selected={selected}
            loading={loading.has(column.status)}
            onLoadMore={() => onLoadMore(column.status)}
            onMove={moveAndFollow}
            onToggleSelect={onToggleSelect}
          />
        ))}
      </div>
      <DragOverlay dropAnimation={null}>
        {dragged && (
          <div className="w-72 cursor-grabbing rounded-lg border border-border bg-surface p-3 shadow-3 motion-safe:rotate-1">
            <p className="truncate text-base font-semibold text-fg">{dragged.name}</p>
            <CardFace card={dragged} today={today} />
          </div>
        )}
      </DragOverlay>
    </DndContext>
  );
}
