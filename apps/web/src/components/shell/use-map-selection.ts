"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { Place } from "@/lib/api/client";
import { stepId, toggle } from "@/lib/results";
import { searchKey, type ShellState } from "@/lib/shell-url";

export type Navigate = (change: Record<string, string | null>, how?: "push" | "replace") => void;

const focusRow = (id: number) =>
  document.querySelector<HTMLElement>(`[data-place="${id}"] h3 button`)?.focus();

/**
 * Which place the keys act on and which are selected: the keyboard cursor, the open card (in the
 * URL), the checked rows, and the moves between them. A new search starts with none of them.
 */
export function useMapSelection(state: ShellState, rows: readonly Place[], navigate: Navigate) {
  const [cursorId, setCursor] = useState<number | null>(null);
  const [picked, setPicked] = useState<ReadonlySet<number>>(new Set());
  const [selecting, setSelecting] = useState(false);

  // A new search drops the cursor and the selection: they named places of the last one.
  const [searchShown, setSearchShown] = useState(() => searchKey(state));
  if (searchShown !== searchKey(state)) {
    setSearchShown(searchKey(state));
    setCursor(null);
    setPicked(new Set());
    setSelecting(false);
  }
  // Keys act only on a place on screen; a cursor whose row was filtered away is dropped.
  const cursor = cursorId !== null && rows.some((place) => place.id === cursorId) ? cursorId : null;
  const pickedIds = rows.filter((place) => picked.has(place.id)).map((place) => place.id);

  const openPlace = useCallback(
    (id: number) => {
      setCursor(id);
      navigate({ place: String(id) }, state.place === null ? "push" : "replace");
    },
    [navigate, state.place],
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
    requestAnimationFrame(() => focusRow(id));
  }, [state.place]);

  const step = (by: 1 | -1) => {
    const next = stepId(
      rows.map((place) => place.id),
      state.place ?? cursor,
      by,
    );
    if (next === null) return;
    if (state.place !== null) return navigate({ place: String(next) }, "replace");
    setCursor(next);
    // Focus follows j and k, so a screen reader names the place 1–5, s and Enter act on. Two frames:
    // the list scrolls the row into view, then the virtualiser renders it.
    requestAnimationFrame(() => requestAnimationFrame(() => focusRow(next)));
  };

  const clearSelection = () => {
    setPicked(new Set());
    setSelecting(false);
  };
  const select = (id: number | null) => {
    setSelecting(true);
    if (id !== null) setPicked((current) => new Set(toggle([...current], id)));
  };
  const pick = (id: number, on: boolean) =>
    setPicked((current) => new Set(on ? [...current, id] : [...current].filter((each) => each !== id)));

  // `s` clicks the Add to CRM the user would click: the bulk bar's, the card's or the row's.
  const save = (ids: number[]) => {
    const scope = pickedIds.length
      ? "[data-bulk]"
      : state.place !== null
        ? "[data-card]"
        : `[data-place="${ids[0]}"]`;
    document.querySelector<HTMLElement>(`${scope} [data-save]`)?.click();
  };

  return {
    cursor,
    picked,
    pickedIds,
    selecting,
    openPlace,
    closeCard,
    step,
    select,
    pick,
    save,
    clearSelection,
  };
}
