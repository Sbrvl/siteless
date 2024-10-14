"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { FacetRail, FilterChips } from "@/components/leads/facet-rail";
import { BulkBar, ColumnMenu, LeadTable } from "@/components/leads/lead-table";
import { PlaceCard } from "@/components/leads/place-card";
import { PRESENCE } from "@/components/leads/presence-badge";
import { ResultsList, type Hover } from "@/components/leads/results-list";
import { MapShell, useIsMobile } from "@/components/map/map-shell";
import { ErrorState } from "@/components/states/error-state";
import { SkeletonRows } from "@/components/states/skeleton-rows";
import { Button } from "@/components/ui/button";
import { DemoBadge } from "@/components/ui/demo-badge";
import { FilterIcon, MapIcon, TableIcon } from "@/components/ui/icons";
import { api, ApiError, unwrap, type PlaceStatus } from "@/lib/api/client";
import { keys, useHealth, useLeads, useRun } from "@/lib/api/queries";
import { useRunEvents } from "@/lib/api/run-events";
import { useStatusChange } from "@/lib/api/status";
import { formatDuration, formatNumber, formatWhen, isTerminal } from "@/lib/format";
import { isPlainKey, isTyping } from "@/lib/keyboard";
import {
  DEFAULT_LEAD_FILTERS,
  filterChips,
  filterLeads,
  leadFiltersFor,
  mapPlaces,
  SORT_LABELS,
  toggle,
  type LeadFilters,
  type LeadSort,
} from "@/lib/leads";
import { usePrefs } from "@/lib/prefs";
import type { SearchFilters } from "@/lib/search";
import { exportHref, ExportMenu } from "./export-menu";
import { costText, currentStatus, RunSummary, RunSwitcher, runNumbers } from "./run-header";
import { RunStatusBadge } from "./run-status-badge";
import { useArrivals } from "./use-arrivals";

// MapLibre needs the DOM and WebGL, so the map renders in the browser only.
const LeadMap = dynamic(() => import("@/components/map/lead-map"), { ssr: false });

const STATUS_KEYS: Record<string, PlaceStatus> = {
  "1": "new",
  "2": "contacted",
  "3": "meeting",
  "4": "won",
  "5": "lost",
};
type View = "map" | "table";

function ViewSwitch({ view, onView }: { view: View; onView: (view: View) => void }) {
  return (
    <div className="seg" role="radiogroup" aria-label="View" aria-keyshortcuts="v">
      <button type="button" role="radio" aria-checked={view === "map"} onClick={() => onView("map")}>
        <MapIcon />
        Map
      </button>
      <button type="button" role="radio" aria-checked={view === "table"} onClick={() => onView("table")}>
        <TableIcon />
        Table
      </button>
    </div>
  );
}

function SortSelect({ sort, onSort }: { sort: LeadSort; onSort: (sort: LeadSort) => void }) {
  return (
    <select
      className="select hide-m w-auto"
      aria-label="Sort leads"
      value={sort}
      onChange={(e) => onSort(e.target.value as LeadSort)}
    >
      {(Object.keys(SORT_LABELS) as LeadSort[]).map((key) => (
        <option key={key} value={key}>
          Sort: {SORT_LABELS[key]}
        </option>
      ))}
    </select>
  );
}

/** A run id that is not a UUID, or a run the API does not have: the same page either way. */
export function RunNotFound() {
  return (
    <div className="mx-auto max-w-[640px] px-4 py-16">
      <ErrorState title="This run does not exist" fix="It may have been deleted, or the link is wrong.">
        <Link href="/runs" className="btn btn-sm">
          All runs
        </Link>
      </ErrorState>
    </div>
  );
}

export function RunView({
  id,
  search,
  view: viewParam,
}: {
  id: string;
  search: SearchFilters;
  view: View | null;
}) {
  const client = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const prefs = usePrefs();
  const mobile = useIsMobile();
  const run = useRun(id);
  const leadsQuery = useLeads(id);
  const health = useHealth();
  const { change, saving } = useStatusChange(id);

  const view: View = viewParam ?? prefs.view;
  const [filters, setFilters] = useState<LeadFilters>(() => leadFiltersFor(search));
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [cursorId, setCursorId] = useState<number | null>(null);
  const [hover, setHover] = useState<Hover>(null);
  const [picked, setPicked] = useState<Set<number>>(new Set());
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sheet, setSheet] = useState(0.56);

  const progress = useRunEvents(
    id,
    {
      // Refetches already in flight finish instead of restarting, so a fast run cannot starve the list.
      onLeads: () => client.invalidateQueries({ queryKey: keys.leads(id) }, { cancelRefetch: false }),
      onEnd: () => {
        client.invalidateQueries({ queryKey: keys.run(id) });
        client.invalidateQueries({ queryKey: keys.leads(id) });
        client.invalidateQueries({ queryKey: keys.runs });
      },
      onDrop: () => {
        client.invalidateQueries({ queryKey: keys.run(id) });
        client.invalidateQueries({ queryKey: keys.leads(id) }, { cancelRefetch: false });
      },
    },
    run.data !== undefined && isTerminal(run.data.status),
  );
  const cancel = useMutation({
    mutationFn: async () =>
      unwrap(await api.POST("/runs/{run_id}/cancel", { params: { path: { run_id: id } } })),
    onSettled: () => client.invalidateQueries({ queryKey: keys.run(id) }),
  });
  const rerun = useMutation({
    mutationFn: async () =>
      unwrap(await api.POST("/runs/{run_id}/rerun", { params: { path: { run_id: id } } })),
    onSuccess: (next) => {
      client.invalidateQueries({ queryKey: keys.runs });
      router.push(`/runs/${next.id}`);
    },
  });

  const all = useMemo(() => leadsQuery.data ?? [], [leadsQuery.data]);
  const leads = useMemo(() => filterLeads(all, filters), [all, filters]);
  const arrived = useArrivals(leadsQuery.data);
  // "Show all places" adds the places that have a website, under the same filters, as grey dots.
  const showSites = prefs.showAll && filters.presence.length === 0;
  const places = useMemo(
    () =>
      mapPlaces(
        showSites ? filterLeads(all, { ...filters, presence: ["none", "social_only", "has_site"] }) : leads,
      ),
    [showSites, all, filters, leads],
  );
  // The map reports its own hover; it clears only a hover it started, not one from the list.
  const onMapHover = useCallback(
    (hoverId: number | null) =>
      setHover((current) =>
        hoverId !== null ? { id: hoverId, from: "map" } : current?.from === "map" ? null : current,
      ),
    [],
  );
  const selected = all.find((lead) => lead.id === selectedId);
  const selectedIndex = leads.findIndex((lead) => lead.id === selectedId);
  const pickedIds = useMemo(
    () => leads.filter((lead) => picked.has(lead.id)).map((lead) => lead.id),
    [leads, picked],
  );

  // A selection keeps the rows that still show; rows the new filters hide leave it for good.
  const changeFilters = useCallback(
    (change: Partial<LeadFilters>) => {
      const next = { ...filters, ...change };
      setFilters(next);
      const shown = new Set(filterLeads(all, next).map((lead) => lead.id));
      setPicked((current) => new Set([...current].filter((leadId) => shown.has(leadId))));
    },
    [filters, all],
  );
  const setView = useCallback(
    (next: View) => {
      const query = new URLSearchParams(params);
      query.set("view", next);
      // The selection belongs to the table: it must not linger unseen behind the map.
      setPicked(new Set());
      router.replace(`${pathname}?${query}`, { scroll: false });
    },
    [params, pathname, router],
  );
  const closeCard = useCallback(() => {
    setCursorId(selectedId);
    setSelectedId(null);
  }, [selectedId]);
  const step = useCallback(
    (by: number) => {
      const from = leads.findIndex((lead) => lead.id === (selectedId ?? cursorId));
      const next = leads[Math.min(leads.length - 1, Math.max(0, from + by))];
      if (!next) return;
      if (selectedId !== null) setSelectedId(next.id);
      else setCursorId(next.id);
    },
    [leads, selectedId, cursorId],
  );

  // j and k move, Enter opens, x selects, 1 to 4 set the status, n the note, e export, v view, f filters.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (!isPlainKey(event) || event.shiftKey) return;
      // Any open menu or dialog, including the Columns menu, owns the keyboard.
      if (document.querySelector("[role=dialog],[role=menu],.menu")) return;
      const target = selectedId ?? cursorId;
      if (event.key === "j" || event.key === "k") step(event.key === "j" ? 1 : -1);
      else if (event.key === "Enter" && !isTyping(event.target) && cursorId !== null) setSelectedId(cursorId);
      else if (event.key === "x" && view === "table" && target !== null)
        setPicked(new Set(toggle([...picked], target)));
      else if (STATUS_KEYS[event.key]) {
        // The selection only counts where it can be seen: the table, with no place card open.
        const bulk = view === "table" && selectedId === null && pickedIds.length > 0;
        const ids = bulk ? pickedIds : target !== null ? [target] : [];
        void change(ids, STATUS_KEYS[event.key]);
      } else if (event.key === "n" && selectedId !== null)
        document.querySelector<HTMLElement>("[data-note]")?.focus();
      else if (event.key === "e" && all.length > 0)
        window.location.assign(exportHref(id, prefs.exportFormat));
      else if (event.key === "v") setView(view === "map" ? "table" : "map");
      else if (event.key === "f") {
        if (view === "map" || mobile) setFiltersOpen(true);
        setTimeout(() => document.querySelector<HTMLElement>("[data-filters] summary")?.focus());
      } else return;
      event.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    step,
    selectedId,
    cursorId,
    view,
    picked,
    pickedIds,
    change,
    id,
    prefs.exportFormat,
    setView,
    mobile,
    all,
  ]);

  if (run.isError && run.error instanceof ApiError && run.error.status === 404) return <RunNotFound />;
  if (run.isError) {
    return (
      <div className="mx-auto max-w-[640px] px-4 py-16">
        <ErrorState title="Could not open this run" fix={run.error.message}>
          <Link href="/runs" className="btn btn-sm">
            All runs
          </Link>
        </ErrorState>
      </div>
    );
  }
  if (!run.data) return <SkeletonRows count={8} label="Loading the run" />;

  const status = currentStatus(run.data.status, progress.status);
  const running = !isTerminal(status);
  const demo = health.data?.mode === "demo";
  const noSite = all.filter((lead) => lead.presence === "none").length;
  const applied = filterChips(filters).length;
  const leadsError = leadsQuery.isError
    ? { message: leadsQuery.error.message, retry: () => leadsQuery.refetch() }
    : undefined;

  const card = selected && (
    <PlaceCard
      lead={selected}
      runId={id}
      position={{ index: Math.max(0, selectedIndex), total: leads.length }}
      onPrevious={() => step(-1)}
      onNext={() => step(1)}
      onClose={closeCard}
      onStatus={(next) => void change([selected.id], next)}
    />
  );
  const cancelButton = running && (
    <Button
      size="sm"
      onClick={() => cancel.mutate()}
      disabled={cancel.isPending || run.data.cancel_requested}
    >
      {cancel.isPending || run.data.cancel_requested ? "Cancelling…" : "Cancel run"}
    </Button>
  );
  const cancelError = cancel.isError && (
    <p role="alert" className="px-4 py-2 text-2 text-danger">
      {cancel.error.message}
    </p>
  );

  if (view === "table") {
    const { total, usd, credits } = runNumbers(run.data, progress);
    const took = formatDuration(run.data.started_at, run.data.finished_at);
    const cost = costText(health.data && demo, !running, credits, usd);
    return (
      <div className="db">
        <div className="db-head">
          <RunSwitcher run={run.data} />
          <span className="tag">{run.data.country}</span>
          {demo && <DemoBadge />}
          <RunStatusBadge status={status} />
          <span className="meta hide-m">
            {formatWhen(run.data.created_at)} · {total} queries
            {cost && ` · ${cost}`}
            {took && ` · took ${took}`}
          </span>
          <div className="actions">
            {cancelButton}
            {!running && (
              <Button className="hide-m" onClick={() => rerun.mutate()} disabled={rerun.isPending}>
                {rerun.isPending ? "Starting…" : "Run again"}
              </Button>
            )}
            {all.length > 0 && <ExportMenu runId={id} variant="primary" />}
          </div>
          {rerun.isError && (
            <p role="alert" className="basis-full text-2 text-danger">
              {rerun.error.message}
            </p>
          )}
        </div>
        <FacetRail
          leads={all}
          filters={filters}
          onChange={changeFilters}
          shown={leads.length}
          open={filtersOpen}
          onClose={mobile ? () => setFiltersOpen(false) : undefined}
        />
        <section className="db-main" aria-label="Leads">
          {applied > 0 && (
            <div className="db-chips">
              <FilterChips filters={filters} onChange={changeFilters} />
            </div>
          )}
          <div className="db-tools">
            <ViewSwitch view={view} onView={setView} />
            <span className="count">
              <span className="mono">{formatNumber(leads.length)}</span> of{" "}
              <span className="mono">{formatNumber(all.length)}</span> leads
            </span>
            <span className="spacer" />
            <button type="button" className="btn btn-sm mobile-only" onClick={() => setFiltersOpen(true)}>
              <FilterIcon />
              Filters {applied > 0 && <span className="mono text-fg-3">{applied}</span>}
            </button>
            <SortSelect sort={filters.sort} onSort={(sort) => changeFilters({ sort })} />
            <ColumnMenu />
          </div>
          {cancelError}
          <div className="scroll">
            {leads.length > 0 ? (
              <LeadTable
                leads={leads}
                picked={picked}
                onPick={setPicked}
                cursorId={cursorId}
                onOpen={setSelectedId}
                openId={selectedId}
              />
            ) : (
              <ResultsList
                leads={[]}
                total={all.length}
                running={running}
                loading={leadsQuery.isPending}
                error={leadsError}
                onClearFilters={() => changeFilters({ ...DEFAULT_LEAD_FILTERS, sort: filters.sort })}
                selectedId={null}
                onOpen={setSelectedId}
                hover={null}
                onHover={() => {}}
                arrived={arrived}
              />
            )}
          </div>
          <div className="db-foot">
            <span>
              {pickedIds.length > 0
                ? `${pickedIds.length} selected of ${leads.length}`
                : `${leads.length} shown`}
            </span>
            <span className="spacer" />
            <span className="hide-m">
              <kbd className="kbd">x</kbd> select · <kbd className="kbd">1</kbd>–<kbd className="kbd">4</kbd>{" "}
              status
            </span>
          </div>
          <BulkBar
            runId={id}
            picked={pickedIds}
            saving={saving}
            onStatus={(next) => void change(pickedIds, next).then((saved) => saved && setPicked(new Set()))}
            onClear={() => setPicked(new Set())}
          />
        </section>
        {card && (
          <aside className="drawer" aria-label="Place">
            {card}
          </aside>
        )}
      </div>
    );
  }

  const toggles = (
    <div className="mapchips" role="group" aria-label="Show on the map">
      {(["none", "social_only"] as const).map((presence) => {
        const { label, Icon } = PRESENCE[presence];
        const on = filters.presence.length === 1 && filters.presence[0] === presence;
        return (
          <button
            key={presence}
            type="button"
            className="mapchip"
            aria-pressed={on}
            onClick={() => changeFilters({ presence: on ? [] : [presence] })}
          >
            <Icon />
            {label} <span className="num">{all.filter((lead) => lead.presence === presence).length}</span>
          </button>
        );
      })}
      <button
        type="button"
        className="mapchip"
        aria-pressed={filters.newOnly}
        onClick={() => changeFilters({ newOnly: !filters.newOnly })}
      >
        New in this run <span className="num">{all.filter((lead) => lead.is_new).length}</span>
      </button>
    </div>
  );

  let pane;
  if (card) pane = card;
  else if (filtersOpen) {
    pane = (
      <div className="pane-body">
        <FacetRail
          leads={all}
          filters={filters}
          onChange={changeFilters}
          shown={leads.length}
          open={mobile}
          onClose={() => setFiltersOpen(false)}
        />
      </div>
    );
  } else {
    pane = (
      <>
        <RunSummary run={run.data} progress={progress} leads={all.length} noSite={noSite} demo={demo} />
        {cancelButton && <div className="pane-tools">{cancelButton}</div>}
        {cancelError}
        <div className="pane-tools">
          <ViewSwitch view={view} onView={setView} />
          <span className="spacer" />
          <button
            type="button"
            className="btn btn-sm"
            aria-keyshortcuts="f"
            onClick={() => setFiltersOpen(true)}
          >
            <FilterIcon />
            Filters {applied > 0 && <span className="mono text-fg-3">{applied}</span>}
          </button>
          {all.length > 0 && <ExportMenu runId={id} />}
        </div>
        {(applied > 0 || all.length > 0) && (
          <div className="pane-tools">
            <FilterChips
              filters={filters}
              onChange={changeFilters}
              trailing={
                <span className="text-2 text-fg-3">
                  {leads.length} of {all.length} · by {SORT_LABELS[filters.sort]}
                </span>
              }
            />
          </div>
        )}
        <ResultsList
          leads={leads}
          total={all.length}
          running={running}
          loading={leadsQuery.isPending}
          error={leadsError}
          onClearFilters={() => changeFilters({ ...DEFAULT_LEAD_FILTERS, sort: filters.sort })}
          selectedId={selectedId ?? cursorId}
          onOpen={setSelectedId}
          hover={hover}
          onHover={setHover}
          arrived={arrived}
        />
        <div className="pane-foot">
          {arrived.size > 0 || running ? (
            <span>
              <i className="arr-key" />
              found in the last 5 s
            </span>
          ) : (
            // Desktop has the legend over the map; the sheet hides that one, so this is the mobile legend.
            <span className="mobile-only">
              <i className="lg-pin none" /> No website <i className="lg-pin social ml-2" /> Social only
            </span>
          )}
          <span className="spacer" />
          <span className="hide-m">
            <kbd className="kbd">j</kbd> <kbd className="kbd">k</kbd> move
          </span>
        </div>
      </>
    );
  }

  return (
    <MapShell
      map={
        <LeadMap
          places={places}
          selectedId={selectedId ?? cursorId}
          revealSelected={selectedId !== null}
          hoveredId={hover?.id ?? null}
          onSelect={setSelectedId}
          onHover={onMapHover}
          fit="places"
          inset={
            mobile
              ? {
                  left: 0,
                  bottom: sheet * (typeof window === "undefined" ? 0 : window.innerHeight - 48),
                }
              : { left: 408, bottom: 0 }
          }
        />
      }
      paneLabel="Run"
      pane={pane}
      tall={Boolean(card)}
      onSheetChange={setSheet}
    >
      {toggles}
    </MapShell>
  );
}
