"use client";

import { ListPicker } from "@/components/lists/list-picker";
import { Bookmark, Navigation, Phone } from "lucide-react";
import type { CSSProperties, Ref } from "react";
import { directionsUrl, shortAddress } from "@/components/place/place-links";
import { PlacePhoto } from "@/components/place/place-photo";
import { buttonClasses } from "@/components/ui/button";
import { cx, focusRing } from "@/components/ui/class-names";
import { PresenceLabel } from "@/components/ui/presence-label";
import { Stars } from "@/components/ui/stars";
import { StatusTag } from "@/components/ui/status-tag";
import type { Place } from "@/lib/api/client";
import { categoryLabel } from "./category";

type ResultRowProps = {
  place: Place;
  /** The keyboard cursor or the open place: the row 1–5, s and Enter act on. */
  active: boolean;
  /** Its pin is hovered on the map: highlighted, but not the current row. */
  hovered: boolean;
  /** Checkboxes show on hover, and on every row once selecting (x) or anything is selected. */
  selecting: boolean;
  picked: boolean;
  onPick: (picked: boolean) => void;
  onOpen: () => void;
  onHover: (hovered: boolean) => void;
  style?: CSSProperties;
  index: number;
  ref?: Ref<HTMLLIElement>;
};

/** One place in the results: name, rating, category and address, presence and phone, a photo or glyph tile. */
export function ResultRow({
  place,
  active,
  hovered,
  selecting,
  picked,
  onPick,
  onOpen,
  onHover,
  style,
  index,
  ref,
}: ResultRowProps) {
  const lead = place.presence !== "has_site";
  const phone = place.phone_display ?? place.phone;
  return (
    <li
      ref={ref}
      data-index={index}
      data-place={place.id}
      style={style}
      onMouseEnter={() => onHover(true)}
      onMouseLeave={() => onHover(false)}
      className={cx(
        "group absolute inset-x-0 top-0 flex gap-3 border-b border-border px-5 py-3.5",
        active || hovered || picked ? "bg-action-soft/50" : "hover:bg-surface-2",
      )}
    >
      <div className="min-w-0 flex-1">
        <h3 className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpen}
            aria-current={active || undefined}
            className={cx(
              "min-w-0 truncate rounded-sm text-left text-lg font-semibold text-fg",
              focusRing,
              "after:absolute after:inset-0",
            )}
          >
            {place.name}
          </button>
          {place.status !== "new" && <StatusTag stage={place.status} className="relative shrink-0" />}
        </h3>
        <Stars rating={place.rating} reviews={place.review_count} />
        <p className="truncate text-sm text-fg-3">
          {categoryLabel(place.category)} · {shortAddress(place.address)}
        </p>
        <p className="mt-0.5 flex min-w-0 items-center gap-1.5 text-sm text-fg-3">
          <PresenceLabel presence={place.presence} />
          {phone && <span className="truncate">· {phone}</span>}
        </p>
        <div className="relative mt-2.5 flex gap-2">
          {place.phone_e164 && (
            <a href={`tel:${place.phone_e164}`} className={buttonClasses("secondary", "sm")}>
              <Phone aria-hidden="true" />
              Call
            </a>
          )}
          <ListPicker placeIds={[place.id]}>
            <button type="button" data-save className={buttonClasses("secondary", "sm")}>
              <Bookmark aria-hidden="true" />
              Save
            </button>
          </ListPicker>
          <a
            href={directionsUrl(place)}
            target="_blank"
            rel="noopener noreferrer"
            className={buttonClasses("secondary", "sm")}
          >
            <Navigation aria-hidden="true" />
            Directions
          </a>
        </div>
      </div>
      <div className="relative size-[84px] shrink-0">
        <PlacePhoto place={place} glyph={32} className="size-full rounded-[10px]" />
        {lead && (
          <span className="absolute right-1.5 bottom-1.5 rounded-md bg-surface px-1.5 text-xs font-bold text-fg tabular-nums shadow-1">
            <span className="sr-only">Score </span>
            {place.score}
          </span>
        )}
        <input
          type="checkbox"
          aria-label={`Select ${place.name}`}
          checked={picked}
          onChange={(event) => onPick(event.target.checked)}
          className={cx(
            "absolute top-1.5 left-1.5 size-[18px] cursor-pointer accent-(--action)",
            selecting || picked
              ? "opacity-100"
              : "opacity-0 group-hover:opacity-100 focus-visible:opacity-100",
          )}
        />
      </div>
    </li>
  );
}
