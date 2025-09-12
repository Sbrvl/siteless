"use client";

import { useDraggable } from "@dnd-kit/core";
import { Ellipsis, Star } from "lucide-react";
import Link from "next/link";
import { useRef, type KeyboardEvent } from "react";
import { FollowUpChip } from "@/components/followups/follow-up-chip";
import { cx, focusRing } from "@/components/ui/class-names";
import { IconButton } from "@/components/ui/icon-button";
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { PresenceLabel } from "@/components/ui/presence-label";
import { STAGES } from "@/components/ui/status-tag";
import type { Card, Stage } from "@/lib/api/board";
import { isPlainKey } from "@/lib/keyboard";
import { categoryLabel } from "@/components/results/category";
import { leadHref } from "@/lib/routes";
import { focusCard, stageForKey } from "./board-keys";

export type CardActions = {
  onMove: (card: Card, stage: Stage) => void;
  onToggleSelect: (card: Card) => void;
};

type BoardCardProps = CardActions & { card: Card; today: string; selected: boolean; selecting: boolean };

function Rating({ card }: { card: Card }) {
  if (card.rating === null) return null;
  return (
    <span
      role="img"
      aria-label={`Rated ${card.rating.toFixed(1)}, ${card.review_count} reviews`}
      className="inline-flex items-center gap-0.5 text-xs text-fg-2"
    >
      {card.rating.toFixed(1)}
      <Star aria-hidden="true" className="size-3 fill-star text-star" strokeWidth={0} />
      <span className="text-fg-3">({card.review_count})</span>
    </span>
  );
}

/** What a card shows; also drawn under the pointer while it is dragged. */
export function CardFace({ card, today }: { card: Card; today: string }) {
  return (
    <>
      <div className="flex items-baseline gap-2">
        <p className="min-w-0 flex-1 truncate text-sm text-fg-3">
          {categoryLabel(card.category)}
          {card.city && ` · ${card.city}`}
        </p>
        <span className="text-xs font-medium text-fg-3 tabular-nums" title="Lead score">
          <span className="sr-only">Lead score </span>
          {card.score}
        </span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
        <PresenceLabel presence={card.presence} className="text-xs [&_svg]:size-3.5" />
        <Rating card={card} />
        {card.follow_up_at && <FollowUpChip date={card.follow_up_at} today={today} />}
      </div>
    </>
  );
}

function MoveMenu({
  card,
  onMove,
  onToggleSelect,
  selected,
}: CardActions & { card: Card; selected: boolean }) {
  // After a move the card remounts in another column; focus goes there, not back to this trigger.
  const moved = useRef(false);
  return (
    <Menu>
      <MenuTrigger asChild>
        <IconButton
          size="sm"
          icon={Ellipsis}
          label={`Move ${card.name}`}
          className="relative z-10 -mt-1 -mr-1.5 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100 data-[state=open]:opacity-100 pointer-coarse:opacity-100"
        />
      </MenuTrigger>
      <MenuContent
        align="end"
        onCloseAutoFocus={(event) => {
          if (moved.current) event.preventDefault();
          moved.current = false;
        }}
      >
        <MenuLabel>Move to</MenuLabel>
        {STAGES.map(({ value, label, icon }, index) => (
          <MenuItem
            key={value}
            icon={icon}
            shortcut={String(index + 1)}
            disabled={value === card.status}
            onSelect={() => {
              moved.current = true;
              onMove(card, value);
            }}
          >
            {label}
          </MenuItem>
        ))}
        <MenuSeparator />
        <MenuItem shortcut="x" onSelect={() => onToggleSelect(card)}>
          {selected ? "Unselect" : "Select"}
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

/**
 * A pipeline card. Drag it to another column, or focus it and press 1–5, or use its "Move to" menu.
 * x selects it, the arrows (or j and k) move between cards, Enter opens the place.
 */
export function BoardCard({ card, today, selected, selecting, onMove, onToggleSelect }: BoardCardProps) {
  // Not all of dnd-kit's attributes: its role="button" and tab stop would hide the link inside. The
  // drag instructions describe the link, which is what takes focus.
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({ id: card.id, data: { card } });

  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    // Keys pressed inside the card's menu bubble here through the portal; they are the menu's.
    if (!event.currentTarget.contains(event.target as Node) || !isPlainKey(event.nativeEvent)) return;
    const stage = stageForKey(event.key);
    if (stage) {
      event.preventDefault();
      onMove(card, stage);
    } else if (event.key === "x") {
      event.preventDefault();
      onToggleSelect(card);
    } else if (focusCard(event.currentTarget, event.key)) {
      event.preventDefault();
    }
  };

  return (
    <article
      ref={setNodeRef}
      {...listeners}
      data-card={card.id}
      aria-label={card.name}
      onKeyDown={onKeyDown}
      className={cx(
        "group relative touch-manipulation rounded-lg border bg-surface p-3 select-none",
        "has-[a:focus-visible]:outline-2 has-[a:focus-visible]:outline-offset-2 has-[a:focus-visible]:outline-focus",
        "transition-[border-color,box-shadow] duration-(--duration-fast) ease-out hover:shadow-1",
        selected ? "border-action" : "border-border",
        isDragging && "opacity-40",
      )}
    >
      <div className="flex items-start gap-2">
        <input
          type="checkbox"
          checked={selected}
          onChange={() => onToggleSelect(card)}
          aria-label={`Select ${card.name}`}
          tabIndex={selecting ? 0 : -1}
          className={cx(
            "relative z-10 mt-0.5 size-4 shrink-0 accent-action",
            selecting || selected
              ? ""
              : "hidden group-focus-within:block group-hover:block pointer-coarse:hidden",
            focusRing,
          )}
        />
        <Link
          href={leadHref(card.id)}
          draggable={false}
          aria-describedby={attributes["aria-describedby"]}
          className="min-w-0 flex-1 truncate text-base font-semibold text-fg no-underline outline-none after:absolute after:inset-0"
        >
          {card.name}
        </Link>
        <MoveMenu card={card} onMove={onMove} onToggleSelect={onToggleSelect} selected={selected} />
      </div>
      <CardFace card={card} today={today} />
    </article>
  );
}
