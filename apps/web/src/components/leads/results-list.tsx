"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { ErrorState } from "@/components/states/error-state";
import { SkeletonRows } from "@/components/states/skeleton-rows";
import { Button } from "@/components/ui/button";
import type { Lead } from "@/lib/api/client";
import { PresenceBadge, Score, TriageStatus } from "./presence-badge";

export type Hover = { id: number; from: "list" | "map" } | null;

type RowProps = {
  lead: Lead;
  selected: boolean;
  hovered: boolean;
  arrived: boolean;
  onOpen: () => void;
  onHover: (hovering: boolean) => void;
};

function ResultRow({ lead, selected, hovered, arrived, onOpen, onHover }: RowProps) {
  return (
    <li data-lead-id={lead.id}>
      <button
        type="button"
        onClick={onOpen}
        onMouseEnter={() => onHover(true)}
        onMouseLeave={() => onHover(false)}
        onFocus={() => onHover(true)}
        onBlur={() => onHover(false)}
        aria-current={selected ? "true" : undefined}
        className={`res ${selected ? "sel" : hovered ? "hover" : ""} ${arrived && !selected ? "arrived" : ""}`}
      >
        <span className="n">{lead.name}</span>
        <span className="side">
          <Score score={lead.score} />
          {lead.status !== "new" && <TriageStatus status={lead.status} />}
        </span>
        <span className="meta">
          <PresenceBadge presence={lead.presence} />
          {lead.rating !== null && (
            <span className="sepd">
              <span className="stars">
                {lead.rating.toFixed(1)} <i>★</i> <span className="cnt">({lead.review_count})</span>
              </span>
            </span>
          )}
          {lead.city && <span className="sepd">{lead.city}</span>}
        </span>
      </button>
    </li>
  );
}

type ResultsListProps = {
  leads: Lead[];
  total: number;
  running: boolean;
  loading: boolean;
  /** The leads fetch failed: say so instead of claiming the run found nothing. */
  error?: { message: string; retry: () => void };
  onClearFilters: () => void;
  selectedId: number | null;
  onOpen: (id: number) => void;
  hover: Hover;
  onHover: (hover: Hover) => void;
  /** Leads that arrived in the last 5 s; their rows carry the accent bar while it fades. */
  arrived: ReadonlySet<number>;
};

/** The run's leads as 64 px rows, in sync with the pins: hovering one rings the other. */
export function ResultsList(props: ResultsListProps) {
  const {
    leads,
    total,
    running,
    loading,
    error,
    onClearFilters,
    selectedId,
    onOpen,
    hover,
    onHover,
    arrived,
  } = props;
  const list = useRef<HTMLUListElement>(null);

  // A pin hovered on the map, or a lead picked with j and k, brings its row into view.
  useEffect(() => {
    const id = hover?.from === "map" ? hover.id : selectedId;
    if (id === null || id === undefined) return;
    list.current?.querySelector(`[data-lead-id="${id}"]`)?.scrollIntoView?.({ block: "nearest" });
  }, [hover, selectedId]);

  let body: ReactNode;
  if (leads.length > 0) {
    body = (
      <ul ref={list} aria-label="Leads" className="results">
        {leads.map((lead) => (
          <ResultRow
            key={lead.id}
            lead={lead}
            selected={lead.id === selectedId}
            hovered={lead.id === hover?.id}
            arrived={arrived.has(lead.id)}
            onOpen={() => onOpen(lead.id)}
            onHover={(on) => onHover(on ? { id: lead.id, from: "list" } : null)}
          />
        ))}
      </ul>
    );
  } else if (error) {
    body = (
      <div className="p-4">
        <ErrorState title="Could not load the leads" fix={error.message}>
          <Button size="sm" onClick={error.retry}>
            Try again
          </Button>
        </ErrorState>
      </div>
    );
  } else if (total > 0) {
    body = (
      <div className="grid justify-items-start gap-2 px-4 py-8">
        <p>No leads match these filters.</p>
        <p className="text-fg-2">
          {total} {total === 1 ? "lead is" : "leads are"} hidden by them.
        </p>
        <Button size="sm" onClick={onClearFilters}>
          Clear filters
        </Button>
      </div>
    );
  } else if (running || loading) {
    body = <SkeletonRows count={6} label="Waiting for the first leads" />;
  } else {
    body = (
      <div className="grid gap-1 px-4 py-8">
        <p className="font-semibold">No leads in this run.</p>
        <p className="max-w-[44ch] text-fg-2">
          The searches came back without businesses to keep. Try a broader trade or a bigger place.
        </p>
      </div>
    );
  }
  return <div className="pane-body">{body}</div>;
}
