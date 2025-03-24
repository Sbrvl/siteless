"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Bbox } from "@/components/map/lead-map";
import { PlaceCard } from "@/components/place/place-card";
import { PlanPane } from "@/components/plan/plan-pane";
import { BulkBar } from "@/components/results/bulk-bar";
import { exportHref } from "@/components/results/export";
import { snapHeights, type Snap } from "@/components/ui/sheet-snap";
import { useHealth } from "@/lib/api/queries";
import { useStatusChange } from "@/lib/api/status";
import { isTerminal, runLabel } from "@/lib/format";
import { stepId, toggle } from "@/lib/results";
import { runNumbers } from "@/lib/run-numbers";
import { bboxParam, hrefWith, pillsParam, searchKey } from "@/lib/shell-url";
import { ProgressCard } from "./progress-card";
import { ExplorePane, RunPane } from "./results-pane";
import { RunsDrawer } from "./runs-drawer";
import { SearchCard } from "./search-card";
import { SidePanel } from "./side-panel";
import { TopControls } from "./top-controls";
import { TradeChips } from "./trade-chips";
import { useIsMobile } from "./use-mobile";
import { useMapKeys } from "./use-map-keys";
import { useScreenData } from "./use-screen-data";
import { useShellState } from "./use-shell-state";
import { useSearchActions } from "./use-search-actions";
import { shortcutHandler } from "./shortcut-handler";

// MapLibre needs the DOM and WebGL, so the map renders in the browser only.
const LeadMap = dynamic(() => import("@/components/map/lead-map"), { ssr: false });

const PANEL_WIDTH = 408;
// The floating chrome over the map's top edge: on a desktop the chips and view switch (12 + 44 px plus a
// margin); on a phone the search card, the view switch and the Layers and compass row below them.
const TOP_CHROME = { desktop: 72, phone: 180 };

/**
 * The map screen: a full-bleed map, the floating search card, trade chips and view switch, and the
 * panel (a bottom sheet on phones) with the explorer, a plan, a run's results or a place card. All of
 * it reads the URL, so reload, back and forward restore what was on screen.
 */
export function MapScreen({ children }: { children?: ReactNode }) {
  const router = useRouter();
  const state = useShellState();
  const data = useScreenData(state);
  const { mode, rows, results } = data;
  const health = useHealth().data;
  const demo = health?.mode === "demo";
  const mobile = useIsMobile();
  const mark = useStatusChange();

  const [collapsed, setCollapsed] = useState(false);
  const [snap, setSnap] = useState<Snap>("half");
  const [hovered, setHovered] = useState<number | null>(null);
  const [cursorId, setCursor] = useState<number | null>(null);
  const [picked, setPicked] = useState<ReadonlySet<number>>(new Set());
  const [selecting, setSelecting] = useState(false);
  const [runsOpen, setRunsOpen] = useState(false);
  // A new search starts with no cursor and nothing selected: they named places of the last one.
  // Keys act only on a place that is on screen; a cursor whose row was filtered away is dropped.
  const cursor = cursorId !== null && rows.some((place) => place.id === cursorId) ? cursorId : null;
  const [searchShown, setSearchShown] = useState(() => searchKey(state));
  if (searchShown !== searchKey(state)) {
    setSearchShown(searchKey(state));
    setCursor(null);
    setPicked(new Set());
    setSelecting(false);
  }
  const [initialBounds] = useState(() => state.bbox ?? undefined);
  const view = useRef<Bbox | null>(state.bbox);
  const moveTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const navigate = useCallback(
    (change: Record<string, string | null>, how: "push" | "replace" = "push") =>
      router[how](hrefWith(new URLSearchParams(window.location.search), change), { scroll: false }),
    [router],
  );
  const openPlace = useCallback(
    (id: number) => {
      setCursor(id);
      if (mobile && snap === "peek") setSnap("half");
      navigate({ place: String(id) }, state.place === null ? "push" : "replace");
    },
    [mobile, snap, navigate, state.place],
  );
  const returnTo = useRef<number | null>(null);
  const closeCard = () => {
    returnTo.current = state.place;
    if (state.place !== null) setCursor(state.place);
    navigate({ place: null });
  };
  // Focus goes back to the row the card was opened from, once the URL has closed the card and the
  // list is no longer inert.
  useEffect(() => {
    const id = returnTo.current;
    if (state.place !== null || id === null) return;
    returnTo.current = null;
    requestAnimationFrame(() =>
      document.querySelector<HTMLElement>(`[data-place="${id}"] h3 button`)?.focus(),
    );
  }, [state.place]);
  const step = (by: 1 | -1) => {
    const next = stepId(
      rows.map((place) => place.id),
      state.place ?? cursor,
      by,
    );
    if (next === null) return;
    if (state.place !== null) navigate({ place: String(next) }, "replace");
    else {
      setCursor(next);
      // Focus follows j and k, so a screen reader names the place 1–5, s and Enter act on. Two
      // frames: the list scrolls the row into view, then the virtualiser renders it.
      requestAnimationFrame(() =>
        requestAnimationFrame(() =>
          document.querySelector<HTMLElement>(`[data-place="${next}"] h3 button`)?.focus(),
        ),
      );
    }
  };
  // `s` opens the list picker the user would click: the bulk bar's, the card's or the row's.
  const save = (ids: number[]) => {
    const scope = pickedIds.length
      ? "[data-bulk]"
      : state.place !== null
        ? "[data-card]"
        : `[data-place="${ids[0]}"]`;
    document.querySelector<HTMLElement>(`${scope} [data-save]`)?.click();
  };
  const pickedIds = rows.filter((place) => picked.has(place.id)).map((place) => place.id);
  const clearSelection = () => {
    setPicked(new Set());
    setSelecting(false);
  };
  const exportLink = (format: typeof data.exportFormat, ids: number[]) =>
    exportHref(format, ids, mode === "run" ? state.run : null);

  const search = useSearchActions(view);
  const onAction = shortcutHandler({
    target: state.place ?? cursor,
    cardOpen: state.place !== null,
    pickedIds,
    step,
    open: () => cursor !== null && state.place === null && (openPlace(cursor), true),
    mark,
    save,
    select: (id) => {
      setSelecting(true);
      if (id !== null) setPicked((current) => new Set(toggle([...current], id)));
    },
    exportNow: (ids) => window.location.assign(exportLink(data.exportFormat, ids)),
    go: (to) => router.push(to),
  });
  useMapKeys({
    enabled: data.singleKeys,
    onAction,
    onEscape: () => {
      if (state.place !== null) closeCard();
      else if (picked.size > 0 || selecting) clearSelection();
      else return false;
      return true;
    },
  });

  // A move that lands after leaving the map must not pull the user back to it.
  useEffect(() => () => clearTimeout(moveTimer.current), []);
  const onMoveEnd = useCallback(
    (bbox: Bbox, byUser: boolean) => {
      view.current = bbox;
      if (!byUser) return;
      clearTimeout(moveTimer.current);
      // Quick successive moves ask for the places once.
      moveTimer.current = setTimeout(() => navigate({ bbox: bboxParam(bbox) }, "replace"), 250);
    },
    [navigate],
  );

  const run = results.run.data;
  const numbers = run ? runNumbers(run, results.progress) : null;
  const running = numbers !== null && !isTerminal(numbers.status);
  // The search as the box shows it, as typed; titles use runLabel's sentence case.
  const searched =
    mode === "run" && run
      ? { niche: run.niche, region: run.region }
      : mode === "plan"
        ? { niche: state.niche, region: state.area ? "this area" : state.where }
        : null;
  const searchText = searched ? `${searched.niche} in ${searched.region}` : "";
  const paneWidth = mobile || collapsed ? 0 : PANEL_WIDTH;
  const sheetHeight = mobile && typeof window !== "undefined" ? snapHeights(window.innerHeight)[snap] : 0;
  const list = {
    activeId: state.place ?? cursor,
    hoveredId: hovered,
    picked,
    selecting,
    onPick: (id: number, on: boolean) =>
      setPicked((current) => new Set(on ? [...current, id] : [...current].filter((each) => each !== id))),
    onOpen: openPlace,
    onHover: setHovered,
    barShown: pickedIds.length > 0 && state.place === null,
  };
  const position = state.place !== null ? rows.findIndex((place) => place.id === state.place) : -1;

  const bulkBar = state.place === null && (
    <BulkBar
      ids={pickedIds}
      onStatus={(status) => void mark(pickedIds, status)}
      exportHref={(format) => exportLink(format, pickedIds)}
      onClear={clearSelection}
    />
  );

  let pane: ReactNode;
  if (mode === "plan")
    pane = (
      <PlanPane
        title={searched ? runLabel(searched) : ""}
        niche={state.niche}
        where={state.where || "the area"}
        planning={data.planning}
        mobile={mobile}
      />
    );
  else if (mode === "run")
    pane = (
      <RunPane
        list={list}
        rows={rows}
        results={results}
        demo={demo}
        pills={state.pills}
        onPills={(pills) => navigate({ f: pillsParam(pills) }, "replace")}
        sort={state.sort}
        onSort={(sort) => navigate({ sort: sort === "best" ? null : sort }, "replace")}
      />
    );
  else
    pane = (
      <ExplorePane
        list={list}
        rows={rows}
        query={data.explorer}
        counts={data.explorerCounts}
        inView={state.bbox !== null}
        status={state.status}
        onStatus={(status) => navigate({ status }, "replace")}
        demoSearches={demo ? (health?.demo_searches ?? []) : []}
      />
    );

  return (
    <main
      id="main"
      tabIndex={-1}
      className="fixed inset-0 overflow-hidden bg-surface-3 outline-none"
      style={{ "--pane-w": `${paneWidth}px` } as CSSProperties}
    >
      <div className="absolute inset-0">
        <LeadMap
          places={data.pins}
          selectedId={state.place ?? cursor}
          hoveredId={hovered}
          onSelect={openPlace}
          onHover={setHovered}
          onMoveEnd={onMoveEnd}
          initialBounds={initialBounds}
          bounds={mode === "explore" ? state.bbox : null}
          fit={data.areas.length ? "areas" : mode === "run" || state.bbox === null ? "places" : null}
          fitKey={searchKey(state)}
          allPlaces={mode === "run"}
          revealSelected={state.place !== null}
          inset={{
            top: mobile ? TOP_CHROME.phone : TOP_CHROME.desktop,
            left: paneWidth,
            bottom: sheetHeight,
          }}
          planAreas={data.areas}
        />
      </div>
      <SidePanel
        mobile={mobile}
        label={mode === "plan" ? "Plan" : mode === "run" ? "Results" : "Your places"}
        collapsed={collapsed}
        onCollapsedChange={setCollapsed}
        snap={snap}
        onSnapChange={setSnap}
      >
        <div className="flex min-h-0 flex-1 flex-col" inert={state.place !== null}>
          {pane}
        </div>
        {state.place !== null && (
          <div data-card className="absolute inset-0 z-10 animate-enter bg-surface">
            <PlaceCard
              key={state.place}
              id={state.place}
              row={rows[position]}
              position={position >= 0 ? { index: position, total: rows.length } : null}
              onBack={closeCard}
              onStep={step}
            />
          </div>
        )}
        {!mobile && bulkBar}
      </SidePanel>
      <div className="pointer-events-none absolute top-3 right-3 left-3 z-[35] flex flex-col gap-2 min-[761px]:right-auto min-[761px]:left-4 min-[761px]:w-[376px]">
        <SearchCard text={searchText} onSearch={search.onSearch} />
        {mobile && (
          <div className="flex justify-end">
            <TopControls onRuns={() => setRunsOpen(true)} />
          </div>
        )}
      </div>
      {!mobile && (
        <div className="pointer-events-none absolute top-3 right-4 left-[calc(var(--pane-w)+16px)] z-(--z-map-chrome) flex items-start justify-between gap-3 transition-[left] duration-(--duration-slow)">
          <TradeChips current={state.niche} onSearch={search.onChip} />
          <TopControls onRuns={() => setRunsOpen(true)} />
        </div>
      )}
      {running && run && numbers && (
        <div className="pointer-events-none absolute top-[116px] left-1/2 z-(--z-map-chrome) -translate-x-1/2 min-[761px]:top-auto min-[761px]:bottom-6 min-[761px]:left-[calc(50%+var(--pane-w)/2)]">
          <ProgressCard
            where={run.region}
            done={numbers.done}
            total={numbers.total}
            progress={results.progress}
            cancelling={results.cancel.isPending || run.cancel_requested}
            onCancel={() => results.cancel.mutate()}
          />
        </div>
      )}
      {/* The sheet moves with a transform, so on a phone the bar sits on the screen instead. */}
      {mobile && <div className="absolute inset-x-0 bottom-0 z-40">{bulkBar}</div>}
      {children}
      <RunsDrawer open={runsOpen} onOpenChange={setRunsOpen} />
    </main>
  );
}
