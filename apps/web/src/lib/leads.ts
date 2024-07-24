import type { FeatureCollection, Point } from "geojson";
import type { Lead, Presence } from "@/lib/api/client";
import type { SearchFilters, WebPresence } from "@/lib/search";

export type LeadSort = "score" | "name" | "rating" | "reviews";

export type LeadFilters = {
  presence: Presence | "any";
  minScore: number;
  minReviews: number;
  minRating: number;
  sort: LeadSort;
};

export const DEFAULT_LEAD_FILTERS: LeadFilters = {
  presence: "any",
  minScore: 0,
  minReviews: 0,
  minRating: 0,
  sort: "score",
};

const SEARCH_PRESENCE: Record<WebPresence, LeadFilters["presence"]> = {
  either: "any",
  none: "none",
  social: "social_only",
};

/** The lead list's filters for a run started from a search with these filters. */
export const leadFiltersFor = (search: SearchFilters): LeadFilters => ({
  ...DEFAULT_LEAD_FILTERS,
  presence: SEARCH_PRESENCE[search.presence],
  minReviews: search.minReviews,
  minRating: search.minRating,
});

export const SORT_LABELS: Record<LeadSort, string> = {
  score: "Best score",
  name: "Name",
  rating: "Rating",
  reviews: "Most reviews",
};

const COMPARE: Record<LeadSort, (a: Lead, b: Lead) => number> = {
  score: (a, b) => b.score - a.score,
  name: (a, b) => a.name.localeCompare(b.name),
  rating: (a, b) => (b.rating ?? -1) - (a.rating ?? -1),
  reviews: (a, b) => b.review_count - a.review_count,
};

/** Filtered and sorted in the browser: a run has at most a few thousand leads, so it is instant. */
export function filterLeads(leads: readonly Lead[], filters: LeadFilters): Lead[] {
  const { presence, minScore, minReviews, minRating, sort } = filters;
  return leads
    .filter(
      (lead) =>
        (presence === "any" || lead.presence === presence) &&
        lead.score >= minScore &&
        lead.review_count >= minReviews &&
        (minRating === 0 || (lead.rating ?? 0) >= minRating),
    )
    .sort((a, b) => COMPARE[sort](a, b) || a.id - b.id);
}

/** Leads that can be drawn on the map, as one GeoJSON source. */
export function leadsGeoJson(leads: readonly Lead[]): FeatureCollection<Point, { id: number }> {
  return {
    type: "FeatureCollection",
    features: leads.flatMap((lead) =>
      lead.lat === null || lead.lng === null
        ? []
        : [
            {
              type: "Feature",
              geometry: { type: "Point", coordinates: [lead.lng, lead.lat] },
              properties: { id: lead.id },
            },
          ],
    ),
  };
}

/** [[west, south], [east, north]] around every lead with coordinates, or null when none has any. */
export function leadBounds(leads: readonly Lead[]): [[number, number], [number, number]] | null {
  const points = leads.filter((lead) => lead.lat !== null && lead.lng !== null) as (Lead & {
    lat: number;
    lng: number;
  })[];
  if (points.length === 0) return null;
  const lngs = points.map((p) => p.lng);
  const lats = points.map((p) => p.lat);
  return [
    [Math.min(...lngs), Math.min(...lats)],
    [Math.max(...lngs), Math.max(...lats)],
  ];
}
