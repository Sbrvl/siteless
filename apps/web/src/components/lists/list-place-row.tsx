"use client";

import { BookmarkMinus, Star } from "lucide-react";
import Link from "next/link";
import type { KeyboardEvent } from "react";
import { FollowUpChip } from "@/components/followups/follow-up-chip";
import { IconButton } from "@/components/ui/icon-button";
import { PresenceLabel } from "@/components/ui/presence-label";
import { StatusTag } from "@/components/ui/status-tag";
import type { Card } from "@/lib/api/board";
import { isPlainKey } from "@/lib/keyboard";
import { leadHref } from "@/lib/routes";

/** The desktop grid shared by the header and every row; on a phone each row is a card. */
export const ROW_GRID =
  "md:grid md:grid-cols-[minmax(0,1fr)_150px_120px_96px_150px_40px] md:items-center md:gap-4";

const NEXT = new Set(["ArrowDown", "j"]);
const PREVIOUS = new Set(["ArrowUp", "k"]);

/** ↑ ↓ (or j k) move between rows; Delete or Backspace removes the focused one. */
function onRowKey(event: KeyboardEvent<HTMLLIElement>, onRemove: () => void) {
  if (!isPlainKey(event.nativeEvent) || event.target !== event.currentTarget.querySelector("a")) return;
  const step = NEXT.has(event.key)
    ? "nextElementSibling"
    : PREVIOUS.has(event.key)
      ? "previousElementSibling"
      : null;
  if (step) {
    event.preventDefault();
    (event.currentTarget[step] as HTMLElement | null)?.querySelector<HTMLElement>("a")?.focus();
  } else if (event.key === "Delete" || event.key === "Backspace") {
    event.preventDefault();
    const row = event.currentTarget;
    const neighbour = (row.nextElementSibling ?? row.previousElementSibling)?.querySelector<HTMLElement>("a");
    onRemove();
    neighbour?.focus();
  }
}

export function ListPlaceRow({
  place,
  today,
  onRemove,
}: {
  place: Card;
  today: string;
  onRemove: () => void;
}) {
  return (
    <li
      onKeyDown={(event) => onRowKey(event, onRemove)}
      className={`relative grid gap-1.5 border-b border-border px-4 py-3 last:border-b-0 hover:bg-surface-2 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:-outline-offset-2 has-[a:focus-visible]:outline-focus md:px-5 ${ROW_GRID}`}
    >
      <div className="min-w-0 pr-10 md:pr-0">
        <Link
          href={leadHref(place.id)}
          className="block truncate text-base font-semibold text-fg no-underline outline-none after:absolute after:inset-0"
        >
          {place.name}
        </Link>
        <p className="truncate text-sm text-fg-3 first-letter:uppercase">
          {place.category}
          {place.city && ` · ${place.city}`}
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 md:contents">
        <PresenceLabel presence={place.presence} />
        <StatusTag stage={place.status} className="justify-self-start" />
        <span className="text-sm text-fg-2 tabular-nums">
          {place.rating === null ? (
            <span className="hidden text-fg-3 md:inline">No rating</span>
          ) : (
            <span
              role="img"
              aria-label={`Rated ${place.rating.toFixed(1)}, ${place.review_count} reviews`}
              className="inline-flex items-center gap-1"
            >
              {place.rating.toFixed(1)}
              <Star aria-hidden="true" className="size-3.5 fill-star text-star" strokeWidth={0} />
              <span className="text-fg-3">({place.review_count})</span>
            </span>
          )}
        </span>
        <span>{place.follow_up_at ? <FollowUpChip date={place.follow_up_at} today={today} /> : null}</span>
      </div>
      <div className="absolute top-2.5 right-3 z-10 md:static">
        <IconButton
          size="sm"
          icon={BookmarkMinus}
          label={`Remove ${place.name} from the list`}
          shortcut="Del"
          onClick={onRemove}
        />
      </div>
    </li>
  );
}
