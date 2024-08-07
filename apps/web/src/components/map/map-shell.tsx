"use client";

import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";

/** Sheet heights on mobile, as a share of the map area: results, a place card or plan, full. */
export const SHEET_SNAPS = [0.56, 0.78, 1] as const;
const MOBILE = "(max-width: 760px)";

const subscribe = (listener: () => void) => {
  const query = window.matchMedia(MOBILE);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
};

/** True below 760 px, where the pane becomes a bottom sheet. The server assumes desktop. */
export const useIsMobile = () =>
  useSyncExternalStore(
    subscribe,
    () => window.matchMedia(MOBILE).matches,
    () => false,
  );

const nearest = (value: number) =>
  SHEET_SNAPS.reduce((best, snap) => (Math.abs(snap - value) < Math.abs(best - value) ? snap : best));

type MapShellProps = {
  /** The world map paints the ocean behind the pane; a tile map runs under it. */
  world?: boolean;
  map: ReactNode;
  pane?: ReactNode;
  paneLabel?: string;
  /** Opens the sheet at 78 % instead of 56 %: a place card or the plan. */
  tall?: boolean;
  /** Floating controls over the map: the search box when there is no pane, toggles, legend, zoom. */
  children?: ReactNode;
  onSheetChange?: (share: number) => void;
};

/**
 * The map fills the main area. On desktop the pane is attached to the left edge; below 760 px it is
 * a bottom sheet with a handle that snaps to 56 %, 78 % or full height when dragged.
 */
export function MapShell({
  world = false,
  map,
  pane,
  paneLabel,
  tall = false,
  children,
  onSheetChange,
}: MapShellProps) {
  const [snap, setSnap] = useState<number>(tall ? SHEET_SNAPS[1] : SHEET_SNAPS[0]);
  const [drag, setDrag] = useState<number | null>(null);
  const shell = useRef<HTMLDivElement>(null);
  const start = useRef({ y: 0, share: 0 });

  // A place card or plan opens the sheet taller; going back to the list lowers it again.
  const [lastTall, setLastTall] = useState(tall);
  if (lastTall !== tall) {
    setLastTall(tall);
    setSnap(tall ? SHEET_SNAPS[1] : SHEET_SNAPS[0]);
  }
  const share = drag ?? snap;
  useEffect(() => onSheetChange?.(snap), [snap, onSheetChange]);

  const height = () => shell.current?.clientHeight ?? 1;
  const handle = {
    onPointerDown: (event: React.PointerEvent<HTMLButtonElement>) => {
      event.currentTarget.setPointerCapture(event.pointerId);
      start.current = { y: event.clientY, share: snap };
      setDrag(snap);
    },
    onPointerMove: (event: React.PointerEvent) => {
      if (drag === null) return;
      const moved = (start.current.y - event.clientY) / height();
      setDrag(Math.min(1, Math.max(0.2, start.current.share + moved)));
    },
    onPointerUp: (event: React.PointerEvent) => {
      if (drag === null) return;
      const moved = Math.abs(event.clientY - start.current.y);
      // A tap (no real drag) steps through the snaps; a drag lands on the nearest one.
      const next =
        moved < 4
          ? SHEET_SNAPS[(SHEET_SNAPS.indexOf(snap as never) + 1) % SHEET_SNAPS.length]
          : nearest(drag);
      setSnap(next);
      setDrag(null);
    },
  };

  return (
    <div
      ref={shell}
      className={`mapshell ${world ? "world" : ""} ${pane ? "" : "nopane"}`}
      style={{ "--sheet-h": `${share * 100}%` } as React.CSSProperties}
    >
      <div className="mapbg">{map}</div>
      {pane && (
        <aside className={`pane ${drag !== null ? "dragging" : ""}`} aria-label={paneLabel}>
          <button
            type="button"
            className="pane-handle"
            aria-label={`Resize the panel, now ${Math.round(share * 100)}% high`}
            {...handle}
          />
          {pane}
        </aside>
      )}
      {children}
    </div>
  );
}
