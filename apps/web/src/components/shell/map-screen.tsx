"use client";

import { useQueryClient } from "@tanstack/react-query";
import dynamic from "next/dynamic";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useRef, useState, type CSSProperties, type ReactNode } from "react";
import type { Bbox } from "@/components/map/lead-map";
import { PlaceCard } from "@/components/place/place-card";
import { SaveDialog } from "@/components/place/save-dialog";
import { PlanPane } from "@/components/plan/plan-pane";
import { BulkBar } from "@/components/results/bulk-bar";
import { exportHref } from "@/components/results/export";
import { snapHeights, type Snap } from "@/components/ui/sheet-snap";
import { cachedPlace } from "@/lib/api/place-cache";
import { useHealth } from "@/lib/api/queries";
import { useStatusChange } from "@/lib/api/status";
import { isTerminal, runLabel } from "@/lib/format";
import { stepId, toggle } from "@/lib/results";
import { runNumbers } from "@/lib/run-numbers";
import { bboxParam, hrefWith, pillsParam, readShell } from "@/lib/shell-url";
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
import { useSearchActions } from "./use-search-actions";
import { shortcutHandler } from "./shortcut-handler";

// MapLibre needs the DOM and WebGL, so the map renders in the browser only.
const LeadMap = dynamic(() => import("@/components/map/lead-map"), { ssr: false });

const PANEL_WIDTH = 408;

/**
 * The map screen: a full-bleed map, the floating search card, trade chips and view switch, and the
 * panel (a bottom sheet on phones) with the explorer, a plan, a run's results or a place card. All of
 * it reads the URL, so reload, back and forward restore what was on screen.
 */
export function MapScreen({ children }: { children?: ReactNode }) {
  const params = useSearchParams();
  const router = useRouter();
  const client = useQueryClient();
  const state = readShell(params);
  const data = useScreenData(state);
  const { mode, rows, results } = data;
  const health = useHealth().data;
  const demo = health?.mode === "demo";
  const mobile = useIsMobile();
  const mark = useStatusChange();

  const [collapsed, setCollapsed] = useState(false);
  const [snap, setSnap] = useState<Snap>("half");
  const [hovered, setHovered] = useState<number | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const [picked, setPicked] = useState<ReadonlySet<number>>(new Set());
  const [selecting, setSelecting] = useState(false);
  const [saveTarget, setSaveTarget] = useState<{ ids: number[]; name: string } | null>(null);
  const [runsOpen, setRunsOpen] = useState(false);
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
  const closeCard = () => {
    const id = state.place;
    navigate({ place: null });
    // Focus goes back to the row the card was opened from, once the list has scrolled to it.
    requestAnimationFrame(() =>
      requestAnimationFrame(() =>
        document.querySelector<HTMLElement>(`[data-place="${id}"] h3 button`)?.focus(),
      ),
    );
  };
  const step = (by: 1 | -1) => {
    const next = stepId(
      rows.map((place) => place.id),
      state.place ?? cursor,
      by,
    );
    if (next === null) return;
    if (state.place !== null) navigate({ place: String(next) }, "replace");
    else setCursor(next);
  };
  const nameOf = (ids: number[]) =>
    ids.length === 1 ? (cachedPlace(client, ids[0])?.name ?? "1 place") : `${ids.length} places`;
  const save = (ids: number[]) => ids.length > 0 && setSaveTarget({ ids, name: nameOf(ids) });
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
  const searchText =
    mode === "run" && run
      ? runLabel(run)
      : mode === "plan"
        ? `${state.niche} in ${state.area ? "this area" : state.where}`
        : "";
  const paneWidth = mobile || collapsed ? 0 : PANEL_WIDTH;
  const sheetHeight = mobile && typeof window !== "undefined" ? snapHeights(window.innerHeight)[snap] : 0;
  const list = {
    activeId: state.place ?? cursor ?? hovered,
    picked,
    selecting,
    onPick: (id: number, on: boolean) =>
      setPicked((current) => new Set(on ? [...current, id] : [...current].filter((each) => each !== id))),
    onOpen: openPlace,
    onSave: (id: number) => save([id]),
    onHover: setHovered,
  };
  const position = state.place !== null ? rows.findIndex((place) => place.id === state.place) : -1;

  const bulkBar = state.place === null && (
    <BulkBar
      count={pickedIds.length}
      onStatus={(status) => void mark(pickedIds, status)}
      onSave={() => save(pickedIds)}
      exportHref={(format) => exportLink(format, pickedIds)}
      onClear={clearSelection}
    />
  );

  let pane: ReactNode;
  if (mode === "plan")
    pane = (
      <PlanPane
        title={searchText}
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
          fit={data.areas.length ? "areas" : mode === "run" || state.bbox === null ? "places" : null}
          revealSelected={state.place !== null}
          inset={{ left: paneWidth, bottom: sheetHeight }}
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
          <div className="absolute inset-0 z-10 animate-enter bg-surface">
            <PlaceCard
              key={state.place}
              id={state.place}
              row={rows[position]}
              position={position >= 0 ? { index: position, total: rows.length } : null}
              onBack={closeCard}
              onStep={step}
              onSave={() => state.place !== null && save([state.place])}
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
      <SaveDialog target={saveTarget} onClose={() => setSaveTarget(null)} />
    </main>
  );
}
