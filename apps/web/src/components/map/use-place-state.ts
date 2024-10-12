"use client";

import type { Map as MapLibre } from "maplibre-gl";
import { useEffect, useRef } from "react";
import { PLACES } from "./layers";
import { newIds, type MapPlace } from "./places";

const APPEAR_MS = 220;

/**
 * Marks one place with a feature-state flag (hover or selected) for as long as it is the given id.
 * `styleKey` changes when the basemap is swapped, which rebuilds the source and drops its state.
 */
export function useFeatureFlag(map: MapLibre | null, flag: string, id: number | null, styleKey: unknown) {
  useEffect(() => {
    if (!map || id === null) return;
    const target = { source: PLACES, id };
    const apply = () => {
      if (map.getSource(PLACES)) map.setFeatureState(target, { [flag]: true });
    };
    if (map.getSource(PLACES)) apply();
    else map.once("idle", apply);
    return () => {
      map.off("idle", apply);
      if (map.getSource(PLACES)) map.setFeatureState(target, { [flag]: false });
    };
  }, [map, flag, id, styleKey]);
}

const easeOut = (t: number) => 1 - (1 - t) ** 3;

/**
 * Places that arrive after the first render (a running search) fade in over 220 ms through the
 * `appear` feature-state, which the pin layers read as opacity. Nothing moves under reduced motion.
 */
export function useAppear(map: MapLibre | null, places: readonly MapPlace[]) {
  const seen = useRef<Set<number> | null>(null);
  useEffect(() => {
    if (!map) return;
    const first = seen.current === null;
    const fresh = first ? [] : newIds(seen.current!, places);
    seen.current = new Set(places.map((place) => place.id));
    if (fresh.length === 0 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const set = (appear: number) => {
      if (!map.getSource(PLACES)) return;
      for (const id of fresh) map.setFeatureState({ source: PLACES, id }, { appear });
    };
    set(0);
    const start = performance.now();
    let frame = requestAnimationFrame(function step(now) {
      const t = Math.min(1, (now - start) / APPEAR_MS);
      set(easeOut(t));
      if (t < 1) frame = requestAnimationFrame(step);
    });
    return () => {
      cancelAnimationFrame(frame);
      set(1);
    };
  }, [map, places]);
}
