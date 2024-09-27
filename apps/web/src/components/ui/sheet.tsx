"use client";

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type RefObject,
} from "react";
import { cx, focusRing } from "./class-names";
import { releaseSnap, snapHeights, stepSnap, type Snap } from "./sheet-snap";

const SNAP_TEXT: Record<Snap, string> = { peek: "collapsed", half: "half height", full: "full height" };
/** A pointer that moves less than this is a tap on the handle, not a drag. */
const TAP_SLOP = 4;

type SheetProps = {
  /** Names the region, e.g. "Results". */
  label: string;
  snap?: Snap;
  defaultSnap?: Snap;
  onSnapChange?: (snap: Snap) => void;
  /** Stays visible at the peek height under the handle, e.g. the run title. */
  header?: ReactNode;
  children: ReactNode;
};

type Drag = {
  startY: number;
  startHeight: number;
  lastY: number;
  lastTime: number;
  velocity: number;
  moved: boolean;
};

function useParentHeight(ref: RefObject<HTMLElement | null>) {
  const [height, setHeight] = useState(0);
  useEffect(() => {
    const parent = ref.current?.parentElement;
    if (!parent) return;
    const measure = () => setHeight(parent.clientHeight);
    measure();
    if (typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", measure);
      return () => window.removeEventListener("resize", measure);
    }
    const observer = new ResizeObserver(measure);
    observer.observe(parent);
    return () => observer.disconnect();
  }, [ref]);
  return height;
}

/**
 * The phone bottom sheet over the map with three snap points. Drag the handle (a fling moves one
 * step), tap it to cycle, or focus it and use the arrow keys. It fills its positioned parent.
 */
export function Sheet({
  label,
  snap: controlled,
  defaultSnap = "half",
  onSnapChange,
  header,
  children,
}: SheetProps) {
  const [uncontrolled, setUncontrolled] = useState<Snap>(defaultSnap);
  const snap = controlled ?? uncontrolled;
  const root = useRef<HTMLElement>(null);
  const heights = snapHeights(useParentHeight(root));
  const drag = useRef<Drag | null>(null);
  const [dragHeight, setDragHeight] = useState<number | null>(null);
  const height = dragHeight ?? heights[snap];

  const setSnap = (next: Snap) => {
    if (controlled === undefined) setUncontrolled(next);
    onSnapChange?.(next);
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    event.currentTarget.setPointerCapture(event.pointerId);
    const now = event.timeStamp;
    drag.current = {
      startY: event.clientY,
      startHeight: height,
      lastY: event.clientY,
      lastTime: now,
      velocity: 0,
      moved: false,
    };
  };
  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const state = drag.current;
    if (!state) return;
    if (!state.moved && Math.abs(event.clientY - state.startY) < TAP_SLOP) return;
    const elapsed = Math.max(1, event.timeStamp - state.lastTime);
    state.velocity = (state.lastY - event.clientY) / elapsed;
    state.lastY = event.clientY;
    state.lastTime = event.timeStamp;
    state.moved = true;
    const next = state.startHeight + (state.startY - event.clientY);
    setDragHeight(Math.min(heights.full, Math.max(heights.peek, next)));
  };
  const onPointerUp = () => {
    const state = drag.current;
    if (state?.moved && dragHeight !== null) setSnap(releaseSnap(snap, dragHeight, state.velocity, heights));
    setDragHeight(null);
  };

  const onHandleClick = () => {
    if (drag.current?.moved) return;
    setSnap(snap === "full" ? "peek" : stepSnap(snap, 1));
  };
  const onHandleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    const direction = event.key === "ArrowUp" ? 1 : event.key === "ArrowDown" ? -1 : 0;
    if (direction === 0) return;
    event.preventDefault();
    setSnap(stepSnap(snap, direction));
  };

  return (
    <section
      ref={root}
      aria-label={label}
      data-snap={snap}
      className="absolute inset-x-0 bottom-0 z-(--z-sheet) flex flex-col rounded-t-xl bg-surface shadow-3"
      style={{
        height: heights.full,
        transform: `translateY(${heights.full - height}px)`,
        transition: dragHeight === null ? "transform var(--duration-slow) var(--ease-standard)" : "none",
      }}
    >
      <div
        className="shrink-0 cursor-grab touch-none active:cursor-grabbing"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <button
          type="button"
          aria-label={`${label}: ${SNAP_TEXT[snap]}. Resize`}
          aria-keyshortcuts="ArrowUp ArrowDown"
          onClick={onHandleClick}
          onKeyDown={onHandleKeyDown}
          className={cx("mx-auto flex h-6 w-16 items-center justify-center rounded-full", focusRing)}
        >
          <span aria-hidden="true" className="h-1 w-9 rounded-full bg-border-control" />
        </button>
        {header}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{children}</div>
    </section>
  );
}
