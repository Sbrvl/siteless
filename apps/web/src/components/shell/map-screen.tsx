"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useState, type CSSProperties, type ReactNode } from "react";
import { download, useSelectionExport } from "@/components/pipeline/export-menu";
import { PlaceCard } from "@/components/place/place-card";
import { BulkBar } from "@/components/results/bulk-bar";
import { runExportHref } from "@/components/results/export";
import { snapHeights, type Snap } from "@/components/ui/sheet-snap";
import { useCrmMembership } from "@/lib/api/crm";
import { useHealth } from "@/lib/api/queries";
import { useStatusChange } from "@/lib/api/status";
import { searchKey } from "@/lib/shell-url";
import { RunningSearch } from "./progress-card";
import { RunsDrawer } from "./runs-drawer";
import { SearchAreaPill } from "./search-area-pill";
import { ScreenPane } from "./screen-pane";
import { shortcutHandler } from "./shortcut-handler";
import { SidePanel } from "./side-panel";
import { TopChrome } from "./top-chrome";
import { useAreaSearch } from "./use-area-search";
import { useMapKeys } from "./use-map-keys";
import { useMapSelection } from "./use-map-selection";
import { useIsMobile } from "./use-mobile";
import { useScreenData } from "./use-screen-data";
import { useSearchActions } from "./use-search-actions";
import { useNavigate, useShellState } from "./use-shell-state";
import { useViewportUrl } from "./use-viewport-url";

// MapLibre needs the DOM and WebGL, so the map renders in the browser only.
const LeadMap = dynamic(() => import("@/components/map/lead-map"), { ssr: false });

const PANEL_WIDTH = 408;
// The floating chrome over the map's top edge: on a desktop the chips and workspace switch (12 + 44 px plus a
// margin); on a phone the search card, the workspace switch and the Layers and compass row below them.
const TOP_CHROME = { desktop: 72, phone: 180 };

/**
 * The map screen: a full-bleed map, the floating search card, trade chips and workspace switch, and the
 * panel (a bottom sheet on phones) with the explorer, a plan, a run's results or a place card. All of
 * it reads the URL, so reload, back and forward restore what was on screen.
 */
export function MapScreen({ children }: { children?: ReactNode }) {
  const router = useRouter();
  const navigate = useNavigate();
  const state = useShellState();
  const data = useScreenData(state);
  const { mode, rows, results, searched, boxText, trade } = data;
  const health = useHealth().data;
  const mobile = useIsMobile();
  const mark = useStatusChange();
  const crm = useCrmMembership();
  const selection = useMapSelection(state, rows, navigate);
  const { cursor, picked, pickedIds, selecting, closeCard, step, clearSelection } = selection;
  const viewport = useViewportUrl(state.bbox, navigate);
  const search = useSearchActions(viewport.view);
  const area = useAreaSearch(searchKey(state), viewport);

  const [collapsed, setCollapsed] = useState(false);
  const [snap, setSnap] = useState<Snap>("half");
  const [hovered, setHovered] = useState<number | null>(null);
  const [runsOpen, setRunsOpen] = useState(false);

  const openPlace = (id: number) => {
    if (mobile && snap === "peek") setSnap("half");
    selection.openPlace(id);
  };
  const selectionExport = useSelectionExport();
  // A run's export carries the run's scores; otherwise the picked places export whether in the CRM or not.
  const exportPlaces = (format: typeof data.exportFormat, ids: number[]) =>
    mode === "run" && state.run
      ? download(runExportHref(format, ids, state.run))
      : void selectionExport.run(ids, format, { crm: false });

  useMapKeys({
    enabled: data.singleKeys,
    onAction: shortcutHandler({
      target: state.place ?? cursor,
      pickedIds,
      step,
      open: () => cursor !== null && state.place === null && (openPlace(cursor), true),
      mark,
      save: selection.save,
      select: selection.select,
      exportNow: (ids) => exportPlaces(data.exportFormat, ids),
      go: (to) => router.push(to),
    }),
    onEscape: () => {
      if (state.place !== null) closeCard();
      else if (picked.size > 0 || selecting) clearSelection();
      else return false;
      return true;
    },
  });

  const paneWidth = mobile || collapsed ? 0 : PANEL_WIDTH;
  const sheetHeight = mobile && typeof window !== "undefined" ? snapHeights(window.innerHeight)[snap] : 0;
  const list = {
    activeId: state.place ?? cursor,
    hoveredId: hovered,
    picked,
    selecting,
    onPick: selection.pick,
    onOpen: openPlace,
    onHover: setHovered,
    barShown: pickedIds.length > 0 && state.place === null,
  };
  const position = state.place !== null ? rows.findIndex((place) => place.id === state.place) : -1;

  const bulkBar = state.place === null && (
    <BulkBar
      ids={pickedIds}
      onStatus={(status) => void mark(pickedIds, status)}
      onAddToCrm={() => void crm.add(pickedIds)}
      onExport={(format) => exportPlaces(format, pickedIds)}
      exporting={selectionExport.exporting}
      onClear={clearSelection}
    />
  );

  return (
    <main
      id="main"
      tabIndex={-1}
      className="fixed inset-0 overflow-clip bg-surface-3 outline-none"
      style={{ "--pane-w": `${paneWidth}px` } as CSSProperties}
    >
      <div className="absolute inset-0">
        <LeadMap
          places={data.pins}
          selectedId={state.place ?? cursor}
          hoveredId={hovered}
          onSelect={openPlace}
          onHover={setHovered}
          onMoveEnd={area.onMoveEnd}
          initialBounds={viewport.initialBounds}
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
          drawing={area.drawing}
          onDrawn={area.onDrawn}
          onDrawCancel={area.onDrawCancel}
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
          <ScreenPane
            state={state}
            data={data}
            list={list}
            health={health}
            mobile={mobile}
            searched={searched}
            navigate={navigate}
            onRedraw={(tool) => area.draw(tool, state.niche)}
          />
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
      <TopChrome
        mobile={mobile}
        text={boxText}
        niche={state.niche}
        search={search}
        onDraw={(tool, niche) => (tool === "view" ? area.searchHere(niche) : area.draw(tool, niche))}
        onRuns={() => setRunsOpen(true)}
      />
      <SearchAreaPill
        shown={area.moved && trade !== "" && area.drawing === null && state.place === null}
        onSearch={() => area.searchHere(trade)}
      />
      <RunningSearch results={results} />
      {/* The sheet moves with a transform, so on a phone the bar sits on the screen instead. */}
      {mobile && <div className="absolute inset-x-0 bottom-0 z-40">{bulkBar}</div>}
      {children}
      <RunsDrawer open={runsOpen} onOpenChange={setRunsOpen} />
    </main>
  );
}
