"use client";

import { useId, useState } from "react";
import { DEFAULT_FILTERS, PRESENCE_LABELS, type SearchFilters, type WebPresence } from "@/lib/search";

type FiltersPopoverProps = {
  filters: SearchFilters;
  onChange: (filters: SearchFilters) => void;
};

const RATINGS = [0, 3.5, 4, 4.5];
const PRESENCES = Object.keys(PRESENCE_LABELS) as WebPresence[];

export function FiltersPopover({ filters, onChange }: FiltersPopoverProps) {
  const id = useId();
  // Raw text, so the field can be emptied while typing; the filter itself stays a whole number.
  const [reviewsText, setReviewsText] = useState(String(filters.minReviews));

  return (
    <div
      role="dialog"
      aria-label="Filters"
      tabIndex={-1}
      className="absolute top-full right-0 z-20 mt-3 flex w-80 origin-top-right flex-col gap-5 rounded-lg bg-surface p-5 text-left shadow-md transition-[opacity,scale] duration-(--dur-base) ease-out outline-none starting:scale-[.97] starting:opacity-0 motion-reduce:starting:scale-100"
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-caption font-medium text-muted">Web presence</legend>
        {PRESENCES.map((presence) => (
          <label key={presence} className="flex cursor-pointer items-center gap-2">
            <input
              autoFocus={filters.presence === presence}
              type="radio"
              name={`${id}-presence`}
              checked={filters.presence === presence}
              onChange={() => onChange({ ...filters, presence })}
              className="size-4 accent-accent"
            />
            {PRESENCE_LABELS[presence]}
          </label>
        ))}
      </fieldset>

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1.5">
          <span className="text-caption font-medium text-muted">Min reviews</span>
          <input
            type="number"
            inputMode="numeric"
            min={0}
            step={1}
            value={reviewsText}
            onChange={(e) => {
              setReviewsText(e.target.value);
              onChange({ ...filters, minReviews: Math.max(0, Math.floor(e.target.valueAsNumber) || 0) });
            }}
            className="h-8 rounded-md border border-border-control bg-surface px-2 font-mono tabular-nums"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-caption font-medium text-muted">Min rating</span>
          <select
            value={filters.minRating}
            onChange={(e) => onChange({ ...filters, minRating: Number(e.target.value) })}
            className="h-8 rounded-md border border-border-control bg-surface px-2"
          >
            {RATINGS.map((rating) => (
              <option key={rating} value={rating}>
                {rating === 0 ? "Any" : `${rating.toFixed(1)}+`}
              </option>
            ))}
          </select>
        </label>
      </div>

      <button
        type="button"
        onClick={() => {
          setReviewsText(String(DEFAULT_FILTERS.minReviews));
          onChange(DEFAULT_FILTERS);
        }}
        className="self-start text-small text-muted underline-offset-2 hover:text-text hover:underline"
      >
        Reset filters
      </button>
    </div>
  );
}
