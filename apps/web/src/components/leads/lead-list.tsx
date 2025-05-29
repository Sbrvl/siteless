"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { ErrorState } from "@/components/states/error-state";
import { SkeletonRows } from "@/components/states/skeleton-rows";
import { Button } from "@/components/ui/button";
import type { Lead, Presence } from "@/lib/api/client";
import { DEFAULT_LEAD_FILTERS, SORT_LABELS, type LeadFilters, type LeadSort } from "@/lib/leads";
import { RATINGS } from "@/lib/search";
import { PRESENCE, PresenceBadge, ScorePill } from "./presence-badge";

export type Hover = { id: number; from: "list" | "map" } | null;

const REVIEWS = [0, 10, 25, 50, 100];

/** The usual choices, plus a value carried over from the search that is not one of them. */
const choices = (usual: number[], current: number) =>
  usual.includes(current) ? usual : [...usual, current].sort((a, b) => a - b);

const SELECT =
  "h-7 rounded-md border border-border-control bg-surface px-2 text-small text-text hover:bg-surface-hover";

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="flex items-center gap-1.5 text-caption text-muted">
      {label}
      {children}
    </label>
  );
}

function Filters({ filters, onChange }: { filters: LeadFilters; onChange: (filters: LeadFilters) => void }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <Field label="Presence">
        <select
          className={SELECT}
          value={filters.presence}
          onChange={(e) => onChange({ ...filters, presence: e.target.value as Presence | "any" })}
        >
          <option value="any">Any</option>
          {(Object.keys(PRESENCE) as Presence[]).map((key) => (
            <option key={key} value={key}>
              {PRESENCE[key].label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Score">
        <select
          className={SELECT}
          value={filters.minScore}
          onChange={(e) => onChange({ ...filters, minScore: Number(e.target.value) })}
        >
          <option value={0}>Any</option>
          <option value={40}>40+</option>
          <option value={70}>70+</option>
        </select>
      </Field>
      <Field label="Reviews">
        <select
          className={SELECT}
          value={filters.minReviews}
          onChange={(e) => onChange({ ...filters, minReviews: Number(e.target.value) })}
        >
          {choices(REVIEWS, filters.minReviews).map((count) => (
            <option key={count} value={count}>
              {count === 0 ? "Any" : `${count}+`}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Rating">
        <select
          className={SELECT}
          value={filters.minRating}
          onChange={(e) => onChange({ ...filters, minRating: Number(e.target.value) })}
        >
          {choices(RATINGS, filters.minRating).map((rating) => (
            <option key={rating} value={rating}>
              {rating === 0 ? "Any" : `${rating.toFixed(1)}+`}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Sort">
        <select
          className={SELECT}
          value={filters.sort}
          onChange={(e) => onChange({ ...filters, sort: e.target.value as LeadSort })}
        >
          {(Object.keys(SORT_LABELS) as LeadSort[]).map((key) => (
            <option key={key} value={key}>
              {SORT_LABELS[key]}
            </option>
          ))}
        </select>
      </Field>
    </div>
  );
}

type RowProps = {
  lead: Lead;
  selected: boolean;
  hovered: boolean;
  onSelect: () => void;
  onHover: (hovering: boolean) => void;
};

function LeadRow({ lead, selected, hovered, onSelect, onHover }: RowProps) {
  return (
    <li data-lead-id={lead.id} className="arrive">
      <button
        type="button"
        onClick={onSelect}
        onMouseEnter={() => onHover(true)}
        onMouseLeave={() => onHover(false)}
        onFocus={() => onHover(true)}
        onBlur={() => onHover(false)}
        aria-current={selected ? "true" : undefined}
        className={`relative flex min-h-16 w-full flex-col justify-center gap-1 px-4 py-2.5 text-left transition-colors duration-(--dur-fast) lg:px-6 ${selected ? "bg-accent-soft" : hovered ? "bg-surface-hover" : "hover:bg-surface-hover"}`}
      >
        {selected && <span aria-hidden="true" className="absolute inset-y-0 left-0 w-0.5 bg-accent" />}
        <span className="flex items-center gap-2">
          <span className="truncate font-medium text-text">{lead.name}</span>
          {lead.is_new && (
            <span className="rounded-sm bg-accent-soft px-1.5 text-caption font-medium text-accent">New</span>
          )}
          <span className="ml-auto shrink-0">
            <ScorePill score={lead.score} />
          </span>
        </span>
        <span className="flex items-center gap-2 text-small text-muted">
          <span className="truncate">{lead.category}</span>
          {lead.phone && (
            <>
              <span aria-hidden="true">·</span>
              <span className="shrink-0 font-mono">{lead.phone_display ?? lead.phone}</span>
            </>
          )}
          <span className="ml-auto shrink-0">
            <PresenceBadge presence={lead.presence} />
          </span>
        </span>
      </button>
    </li>
  );
}

type LeadListProps = {
  leads: Lead[];
  total: number;
  running: boolean;
  loading: boolean;
  /** The leads fetch failed: say so instead of claiming the run found nothing. */
  error?: { message: string; retry: () => void };
  filters: LeadFilters;
  onFiltersChange: (filters: LeadFilters) => void;
  selectedId: number | null;
  onSelect: (id: number) => void;
  hover: Hover;
  onHover: (hover: Hover) => void;
};

export function LeadList(props: LeadListProps) {
  const {
    leads,
    total,
    running,
    loading,
    error,
    filters,
    onFiltersChange,
    selectedId,
    onSelect,
    hover,
    onHover,
  } = props;
  const list = useRef<HTMLUListElement>(null);

  // A pin hovered on the map brings its row into view; hovering rows never scrolls the list.
  useEffect(() => {
    if (hover?.from !== "map") return;
    list.current?.querySelector(`[data-lead-id="${hover.id}"]`)?.scrollIntoView({ block: "nearest" });
  }, [hover]);

  let body: ReactNode;
  if (leads.length > 0) {
    body = (
      <ul ref={list} aria-label="Leads" className="divide-y divide-border">
        {leads.map((lead) => (
          <LeadRow
            key={lead.id}
            lead={lead}
            selected={lead.id === selectedId}
            hovered={lead.id === hover?.id}
            onSelect={() => onSelect(lead.id)}
            onHover={(on) => onHover(on ? { id: lead.id, from: "list" } : null)}
          />
        ))}
      </ul>
    );
  } else if (error) {
    body = (
      <div className="p-4">
        <ErrorState title="Could not load the leads" fix={error.message}>
          <Button onClick={error.retry}>Try again</Button>
        </ErrorState>
      </div>
    );
  } else if (total > 0) {
    body = (
      <div className="flex flex-col items-center gap-3 px-6 py-12 text-center">
        <p className="text-muted">No leads match these filters.</p>
        <Button onClick={() => onFiltersChange(DEFAULT_LEAD_FILTERS)}>Clear filters</Button>
      </div>
    );
  } else if (running || loading) {
    body = <SkeletonRows count={6} label="Waiting for the first leads" />;
  } else {
    body = (
      <div className="flex flex-col items-center gap-2 px-6 py-12 text-center">
        <p className="text-h2 font-semibold">No leads in this run.</p>
        <p className="max-w-[44ch] text-muted">
          The searches came back empty. Try a broader trade or a bigger city.
        </p>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5 lg:px-6">
        <Filters filters={filters} onChange={onFiltersChange} />
        <p className="font-mono text-caption text-muted tabular-nums">
          {leads.length === total ? total : `${leads.length} of ${total}`}
        </p>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">{body}</div>
    </div>
  );
}
