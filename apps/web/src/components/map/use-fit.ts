"use client";

import type { Map as MapLibre } from "maplibre-gl";
import { useEffect, useMemo, useRef } from "react";
import { cameraMove, isInView, movedByUser, paddingFor, type Inset } from "./camera";
import { boundsOf, circleRing, type LatLng } from "./geo";
import type { MapPlace } from "./places";

/** A circle a plan searches; a drawn shape's plan also carries the shape, drawn in its place. */
export type PlanArea = { lat: number; lng: number; radius_km: number; label: string; shape?: LatLng[] };

/** What the camera frames: the places as they arrive, the plan's areas, or nothing (the user drives). */
export type Fit = "places" | "areas" | null;

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Every point the camera must show for the plan's areas: each circle's outline. */
const areaPoints = (areas: readonly PlanArea[]): LatLng[] =>
  areas.flatMap((area) => circleRing(area, area.radius_km).map(([lng, lat]) => ({ lat, lng })));

type FitOptions = {
  fit: Fit;
  places: readonly MapPlace[];
  areas: readonly PlanArea[];
  selectedId: number | null;
  /** The selected place's card is open, so its pin must stay visible. */
  reveal: boolean;
  inset: Inset;
  /** The search being framed (a run or plan); a new one frames again even after the user moved. */
  fitKey: string;
};

/**
 * Frames the places as a search fills the map, until the user moves the camera themselves, and
 * keeps an open place in the part of the map the panel leaves visible.
 */
export function useFit(
  map: MapLibre | null,
  { fit, places, areas, selectedId, reveal, inset, fitKey }: FitOptions,
) {
  const userMoved = useRef(false);
  // What is framed, as a key: a stage change keeps it, an arrival or a new plan changes it.
  const shownIds = useMemo(
    () =>
      fit === "areas"
        ? areas.map((area) => `${area.lat},${area.lng},${area.radius_km}`).join("|")
        : places.map((place) => place.id).join(","),
    [fit, areas, places],
  );
  const last = useRef({ shownIds: "", top: -1, left: -1, bottom: -1 });

  useEffect(() => {
    if (!map) return;
    const onStart = (event: { originalEvent?: unknown; byUser?: boolean }) => {
      if (movedByUser(event)) userMoved.current = true;
    };
    map.on("movestart", onStart);
    return () => {
      map.off("movestart", onStart);
    };
  }, [map]);

  // Declared before the framing effect so it runs first for the same render.
  useEffect(() => {
    userMoved.current = false;
  }, [fitKey]);

  useEffect(() => {
    if (!map) return;
    const padding = paddingFor(inset, map.getContainer().clientWidth);
    const duration = reducedMotion() || last.current.left < 0 ? 0 : 400;
    const follow = () => {
      const bounds = boundsOf(fit === "areas" ? areaPoints(areas) : fit === "places" ? places : []);
      if (!bounds || userMoved.current) return;
      // A tall sheet can cover most of the map: the places are fitted above at most 56 % of it.
      const height = map.getContainer().clientHeight;
      const bottom = Math.min(padding.bottom, height * 0.56 + 40);
      map.fitBounds(bounds, { padding: { ...padding, bottom }, maxZoom: 14, duration });
    };
    const revealSelected = () => {
      const place = places.find((candidate) => candidate.id === selectedId);
      if (!place) return false;
      const container = map.getContainer();
      const size = { width: container.clientWidth, height: container.clientHeight };
      // The pin's label sits above it, so the pin needs a little more room at the top.
      const visible = isInView(map.project([place.lng, place.lat]), size, {
        ...padding,
        top: padding.top + 40,
      });
      // A place opened while zoomed far out is shown at street level.
      if (!visible || map.getZoom() < 10)
        map.easeTo({ center: place, zoom: Math.max(map.getZoom(), 13), padding, duration });
      return true;
    };
    const move = cameraMove({
      reveal,
      placesChanged: shownIds !== last.current.shownIds,
      paddingChanged:
        inset.top !== last.current.top ||
        inset.left !== last.current.left ||
        inset.bottom !== last.current.bottom,
      hasSelection: selectedId !== null,
    });
    last.current = { shownIds, top: inset.top, left: inset.left, bottom: inset.bottom };
    if (move === "reveal" && !revealSelected()) follow();
    if (move === "follow") follow();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- places and areas are read through shownIds, so a stage change does not move the camera
  }, [map, fit, shownIds, inset.top, inset.left, inset.bottom, selectedId, reveal]);
}
