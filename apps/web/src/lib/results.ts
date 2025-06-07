import type { MapPlace } from "@/components/map/places";
import { distanceKm, insideRing, type LatLng } from "@/components/map/geo";
import type { Place, PlaceStatus } from "@/lib/api/client";
import type { Pills, Shape, Sort } from "@/lib/shell-url";

export const SORT_LABELS: Record<Sort, string> = {
  best: "Best match",
  rating: "Rating",
  reviews: "Reviews",
  distance: "Distance from centre",
};

const PILL_TESTS: Record<keyof Pills, (place: Place) => boolean> = {
  leads: (place) => place.presence !== "has_site",
  rated: (place) => (place.rating ?? 0) >= 4,
  phone: (place) => Boolean(place.phone_e164 ?? place.phone),
  fresh: (place) => place.status === "new",
};

const far = (place: Place, centre: LatLng | null) =>
  centre && place.lat !== null && place.lng !== null
    ? distanceKm(centre, { lat: place.lat, lng: place.lng })
    : Number.POSITIVE_INFINITY;

/** Results in the browser: a run has at most a few thousand places, so filters and sort are instant. */
export function applyResults<T extends Place>(
  places: readonly T[],
  pills: Pills,
  sort: Sort,
  centre: LatLng | null = null,
): T[] {
  const on = (Object.keys(PILL_TESTS) as (keyof Pills)[]).filter((pill) => pills[pill]);
  const compare: Record<Sort, (a: T, b: T) => number> = {
    best: (a, b) => b.score - a.score,
    rating: (a, b) => (b.rating ?? -1) - (a.rating ?? -1),
    reviews: (a, b) => b.review_count - a.review_count,
    distance: (a, b) => far(a, centre) - far(b, centre),
  };
  return places
    .filter((place) => on.every((pill) => PILL_TESTS[pill](place)))
    .sort((a, b) => compare[sort](a, b) || a.id - b.id);
}

/** Stages someone has acted on: what "Contacted" counts in a run header. */
const WORKED: ReadonlySet<PlaceStatus> = new Set(["contacted", "meeting", "won"]);

/** The run header's numbers: leads by presence, places worked, and every place the run saw. */
export function runCounts(places: readonly Place[]) {
  return {
    none: places.filter((place) => place.presence === "none").length,
    social: places.filter((place) => place.presence === "social_only").length,
    contacted: places.filter((place) => WORKED.has(place.status)).length,
    seen: places.length,
  };
}

/** Places that can be drawn on the map, in the map's own shape; places without coordinates are left out. */
export function mapPlaces(places: readonly Place[]): MapPlace[] {
  return places.flatMap((place) =>
    place.lat === null || place.lng === null
      ? []
      : [
          {
            id: place.id,
            name: place.name,
            lat: place.lat,
            lng: place.lng,
            presence: place.presence,
            category: place.category,
            stage: place.status,
            score: place.score,
            rating: place.rating,
            reviewCount: place.review_count,
          },
        ],
  );
}

/** The place `by` steps after `id` in the list, stopping at the ends; the first one when none is open. */
export function stepId(ids: readonly number[], id: number | null, by: 1 | -1): number | null {
  if (ids.length === 0) return null;
  const at = id === null ? -1 : ids.indexOf(id);
  if (at === -1) return ids[by === 1 ? 0 : ids.length - 1];
  return ids[Math.min(ids.length - 1, Math.max(0, at + by))];
}

/** Adds the value when absent, removes it when present. */
export const toggle = <T>(values: readonly T[], value: T): T[] =>
  values.includes(value) ? values.filter((v) => v !== value) : [...values, value];

/**
 * A drawn shape's places: the API searched the circle around the shape, so the ones outside the
 * shape go. A place with no position cannot be placed either way, and stays.
 */
export const insideShape = <T extends Place>(places: T[], shape: Shape): T[] =>
  places.filter(
    (place) =>
      place.lat === null || place.lng === null || insideRing({ lat: place.lat, lng: place.lng }, shape),
  );
