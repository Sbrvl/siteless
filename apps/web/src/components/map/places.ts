import type { FeatureCollection, Point } from "geojson";
import { badgeIcon, placeIcon } from "./icons";
import type { MapTheme } from "./palette";

/** What the map needs to know about a place. A lead from the API has all of it. */
export type MapPlace = {
  id: number;
  name: string;
  lat: number;
  lng: number;
  presence: "none" | "social_only" | "has_site";
  category: string;
  /** Pipeline stage: new, contacted, meeting, won, lost (skipped until the CRM lands). */
  stage: string;
  score: number;
  rating: number | null;
  reviewCount: number;
};

export type PlaceProps = {
  id: number;
  name: string;
  presence: MapPlace["presence"];
  /** 1 for a lead, 0 for a place with a website: summed into each cluster's lead count. */
  lead: 0 | 1;
  score: number;
  icon: string;
  badge: string | null;
};

/** Places as the one GeoJSON source every pin, label, cluster and the density layer read. */
export function placesGeoJson(
  places: readonly MapPlace[],
  theme: MapTheme,
): FeatureCollection<Point, PlaceProps> {
  return {
    type: "FeatureCollection",
    features: places.map((place) => ({
      type: "Feature",
      id: place.id,
      geometry: { type: "Point", coordinates: [place.lng, place.lat] },
      properties: {
        id: place.id,
        name: place.name,
        presence: place.presence,
        lead: place.presence === "has_site" ? 0 : 1,
        score: place.score,
        icon: placeIcon(place, theme),
        badge: badgeIcon(place.stage, theme),
      },
    })),
  };
}

/** Ids present now that were not before: the places that should fade in. */
export function newIds(before: ReadonlySet<number>, places: readonly MapPlace[]): number[] {
  return places.filter((place) => !before.has(place.id)).map((place) => place.id);
}
