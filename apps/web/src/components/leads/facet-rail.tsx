"use client";

import { useState, type ReactNode } from "react";
import { ChevronIcon, CloseIcon } from "@/components/ui/icons";
import type { Lead, PlaceStatus, Presence } from "@/lib/api/client";
import { DEFAULT_LEAD_FILTERS, facetCounts, filterChips, toggle, type LeadFilters } from "@/lib/leads";
import { PRESENCE, TRIAGE } from "./presence-badge";

const SHOWN = 8;

function Facet({
  name,
  applied,
  open,
  children,
}: {
  name: string;
  applied: number;
  open?: boolean;
  children: ReactNode;
}) {
  return (
    <details className="facet" open={open}>
      <summary>
        <ChevronIcon className="icon" />
        {name}
        {applied > 0 && (
          <span className="applied" aria-label={`${applied} applied`}>
            {applied}
          </span>
        )}
      </summary>
      <div className="opts">{children}</div>
    </details>
  );
}

function Option({
  label,
  count,
  checked,
  onToggle,
}: {
  label: string;
  count: number;
  checked: boolean;
  onToggle: () => void;
}) {
  return (
    <label className={`opt ${count === 0 && !checked ? "zero" : ""}`}>
      <input type="checkbox" className="check" checked={checked} onChange={onToggle} />
      <span>{label}</span>
      <span className="c">{count}</span>
    </label>
  );
}

function AtLeast({
  label,
  value,
  max,
  step = 1,
  onChange,
  note,
}: {
  label: string;
  value: number;
  max: number;
  step?: number;
  onChange: (value: number) => void;
  note: string;
}) {
  return (
    <>
      <label className="range">
        at least
        <input
          className="input"
          type="number"
          inputMode="decimal"
          aria-label={`${label}, at least`}
          min={0}
          max={max}
          step={step}
          value={value || ""}
          placeholder="0"
          onChange={(e) => onChange(Math.min(max, Math.max(0, Number(e.target.value) || 0)))}
        />
        {max === 100 ? "of 100" : null}
      </label>
      <p className="text-2 text-fg-3">{note}</p>
    </>
  );
}

/** City or category: the values in the run, most common first, with "Show all n" after eight. */
function ValueList({
  values,
  picked,
  onToggle,
}: {
  values: [string, number][];
  picked: string[];
  onToggle: (value: string) => void;
}) {
  const [all, setAll] = useState(false);
  const shown = all ? values : values.slice(0, SHOWN);
  return (
    <>
      {shown.map(([value, count]) => (
        <Option
          key={value}
          label={value || "Unknown"}
          count={count}
          checked={picked.includes(value)}
          onToggle={() => onToggle(value)}
        />
      ))}
      {values.length > SHOWN && (
        <button type="button" className="linkbtn justify-self-start py-1" onClick={() => setAll(!all)}>
          {all ? "Show fewer" : `Show all ${values.length}`}
        </button>
      )}
    </>
  );
}

type FacetRailProps = {
  leads: readonly Lead[];
  filters: LeadFilters;
  onChange: (change: Partial<LeadFilters>) => void;
  /** Shown leads: the "at least" notes and the mobile sheet's "Show n leads" button. */
  shown: number;
  /** The rail opened as a sheet (mobile, or the map pane): it gets a close button. */
  onClose?: () => void;
  open?: boolean;
};

/** Apollo-style filters: every facet with counts that say what ticking an option would show. */
export function FacetRail({ leads, filters, onChange, shown, onClose, open = false }: FacetRailProps) {
  const counts = facetCounts(leads, filters);
  const applied = filterChips(filters).length;

  return (
    <aside className={`rail ${open ? "open" : ""}`} aria-label="Filters" data-filters>
      <div className="rail-head">
        Filters
        <span className="flex items-center gap-2">
          {applied > 0 && (
            <button
              type="button"
              className="linkbtn"
              onClick={() => onChange({ ...DEFAULT_LEAD_FILTERS, sort: filters.sort })}
            >
              Clear all
            </button>
          )}
          {onClose && (
            <button
              type="button"
              className="btn btn-ghost btn-sm btn-icon"
              aria-label="Close filters"
              onClick={onClose}
            >
              <CloseIcon />
            </button>
          )}
        </span>
      </div>
      <Facet name="Presence" applied={filters.presence.length} open>
        {(Object.keys(PRESENCE) as Presence[]).map((presence) => (
          <Option
            key={presence}
            label={PRESENCE[presence].label}
            count={counts.presence.get(presence) ?? 0}
            checked={filters.presence.includes(presence)}
            onToggle={() => onChange({ presence: toggle(filters.presence, presence) })}
          />
        ))}
      </Facet>
      <Facet name="Score" applied={filters.minScore > 0 ? 1 : 0} open>
        <AtLeast
          label="Score"
          value={filters.minScore}
          max={100}
          onChange={(minScore) => onChange({ minScore })}
          note={`${shown} leads score ${filters.minScore || 0} or more`}
        />
      </Facet>
      <Facet name="Status" applied={filters.statuses.length} open>
        {(Object.keys(TRIAGE) as PlaceStatus[]).map((status) => (
          <Option
            key={status}
            label={TRIAGE[status].label}
            count={counts.status.get(status) ?? 0}
            checked={filters.statuses.includes(status)}
            onToggle={() => onChange({ statuses: toggle(filters.statuses, status) })}
          />
        ))}
      </Facet>
      <Facet name="City" applied={filters.cities.length} open>
        <ValueList
          values={counts.city}
          picked={filters.cities}
          onToggle={(city) => onChange({ cities: toggle(filters.cities, city) })}
        />
      </Facet>
      <Facet name="New in this run" applied={filters.newOnly ? 1 : 0}>
        <Option
          label="Only leads first seen in this run"
          count={counts.newCount}
          checked={filters.newOnly}
          onToggle={() => onChange({ newOnly: !filters.newOnly })}
        />
      </Facet>
      <Facet name="Rating" applied={filters.minRating > 0 ? 1 : 0}>
        <AtLeast
          label="Rating"
          value={filters.minRating}
          max={5}
          step={0.1}
          onChange={(minRating) => onChange({ minRating })}
          note={`${shown} leads rated ${filters.minRating || 0} or more`}
        />
      </Facet>
      <Facet name="Reviews" applied={filters.minReviews > 0 ? 1 : 0}>
        <AtLeast
          label="Reviews"
          value={filters.minReviews}
          max={100000}
          onChange={(minReviews) => onChange({ minReviews })}
          note={`${shown} leads with ${filters.minReviews || 0} or more reviews`}
        />
      </Facet>
      <Facet name="Category" applied={filters.categories.length}>
        <ValueList
          values={counts.category}
          picked={filters.categories}
          onToggle={(category) => onChange({ categories: toggle(filters.categories, category) })}
        />
      </Facet>
      {onClose && (
        <div className="sticky bottom-0 border-t border-line bg-bg p-3">
          <button type="button" className="btn btn-primary w-full" onClick={onClose}>
            Show {shown} {shown === 1 ? "lead" : "leads"}
          </button>
        </div>
      )}
    </aside>
  );
}

/** The applied filters as removable chips, then "Clear", and what is showing. */
export function FilterChips({
  filters,
  onChange,
  trailing,
}: {
  filters: LeadFilters;
  onChange: (change: Partial<LeadFilters>) => void;
  trailing?: ReactNode;
}) {
  const chips = filterChips(filters);
  return (
    <div className="chips">
      {chips.map((chip) => (
        <span key={chip.id} className="chip">
          <span className="k">{chip.label}</span>
          {chip.value}
          <button
            type="button"
            aria-label={`Remove the ${chip.label.toLowerCase()} filter`}
            onClick={() => onChange(chip.clear)}
          >
            <CloseIcon />
          </button>
        </span>
      ))}
      {chips.length > 1 && (
        <button
          type="button"
          className="linkbtn"
          onClick={() => onChange({ ...DEFAULT_LEAD_FILTERS, sort: filters.sort })}
        >
          Clear
        </button>
      )}
      {trailing}
    </div>
  );
}
