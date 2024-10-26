import type { FeatureCollection, Point } from "geojson";
import type { Lead, PlaceStatus, Presence } from "@/lib/api/client";
import type { SearchFilters, WebPresence } from "@/lib/search";

export type LeadSort = "score" | "name" | "rating" | "reviews" | "first_seen";

/** One filter state shared by the map toggles, the facet rail and the chips. */
export type LeadFilters = {
  /** Empty means the default view: no website and social only; a site-owning lead shows only when ticked. */
  presence: Presence[];
  minScore: number;
  minRating: number;
  minReviews: number;
  statuses: PlaceStatus[];
  cities: string[];
  categories: string[];
  newOnly: boolean;
  sort: LeadSort;
};

export const DEFAULT_LEAD_FILTERS: LeadFilters = {
  presence: [],
  minScore: 0,
  minRating: 0,
  minReviews: 0,
  statuses: [],
  cities: [],
  categories: [],
  newOnly: false,
  sort: "score",
};

const SEARCH_PRESENCE: Record<WebPresence, Presence[]> = {
  either: [],
  none: ["none"],
  social: ["social_only"],
};

/** The lead filters for a run opened from a search URL that carried filters. */
export const leadFiltersFor = (search: SearchFilters): LeadFilters => ({
  ...DEFAULT_LEAD_FILTERS,
  presence: SEARCH_PRESENCE[search.presence],
  minReviews: search.minReviews,
  minRating: search.minRating,
});

export const SORT_LABELS: Record<LeadSort, string> = {
  score: "score",
  name: "name",
  rating: "rating",
  reviews: "reviews",
  first_seen: "first seen",
};

const COMPARE: Record<LeadSort, (a: Lead, b: Lead) => number> = {
  score: (a, b) => b.score - a.score,
  name: (a, b) => a.name.localeCompare(b.name),
  rating: (a, b) => (b.rating ?? -1) - (a.rating ?? -1),
  reviews: (a, b) => b.review_count - a.review_count,
  first_seen: (a, b) => b.first_seen_at.localeCompare(a.first_seen_at),
};

export type Facet = "presence" | "score" | "rating" | "reviews" | "status" | "city" | "category" | "new";

const TESTS: Record<Facet, (lead: Lead, filters: LeadFilters) => boolean> = {
  presence: (lead, { presence }) =>
    presence.length ? presence.includes(lead.presence) : lead.presence !== "has_site",
  score: (lead, { minScore }) => lead.score >= minScore,
  rating: (lead, { minRating }) => minRating === 0 || (lead.rating ?? 0) >= minRating,
  reviews: (lead, { minReviews }) => lead.review_count >= minReviews,
  status: (lead, { statuses }) => !statuses.length || statuses.includes(lead.status),
  city: (lead, { cities }) => !cities.length || cities.includes(lead.city),
  category: (lead, { categories }) => !categories.length || categories.includes(lead.category),
  new: (lead, { newOnly }) => !newOnly || lead.is_new,
};
const FACETS = Object.keys(TESTS) as Facet[];

/** Whether a lead passes every filter, or every filter but one (for that facet's own counts). */
const matches = (lead: Lead, filters: LeadFilters, except?: Facet) =>
  FACETS.every((facet) => facet === except || TESTS[facet](lead, filters));

/** Filtered and sorted in the browser: a run has at most a few thousand leads, so it is instant. */
export function filterLeads(leads: readonly Lead[], filters: LeadFilters): Lead[] {
  return leads
    .filter((lead) => matches(lead, filters))
    .sort((a, b) => COMPARE[filters.sort](a, b) || a.id - b.id);
}

const tally = <K extends string>(values: K[]) => {
  const counts = new Map<K, number>();
  for (const value of values) counts.set(value, (counts.get(value) ?? 0) + 1);
  return counts;
};
const byCount = (counts: Map<string, number>) =>
  [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));

export type FacetCounts = {
  presence: Map<Presence, number>;
  status: Map<PlaceStatus, number>;
  /** Values present in the run, most common first. */
  city: [string, number][];
  category: [string, number][];
  newCount: number;
};

/**
 * Counts per facet option, each computed with every other facet applied, so a count says what
 * ticking that option would show. Cities and categories list every value in the run, even at zero.
 */
export function facetCounts(leads: readonly Lead[], filters: LeadFilters): FacetCounts {
  const pool = (facet: Facet) => leads.filter((lead) => matches(lead, filters, facet));
  const withZeros = (all: string[], present: string[]) => {
    const counts = tally(present);
    for (const value of all) if (!counts.has(value)) counts.set(value, 0);
    return byCount(counts);
  };
  return {
    presence: tally(pool("presence").map((lead) => lead.presence)),
    status: tally(pool("status").map((lead) => lead.status)),
    city: withZeros(
      leads.map((lead) => lead.city),
      pool("city").map((lead) => lead.city),
    ),
    category: withZeros(
      leads.map((lead) => lead.category),
      pool("category").map((lead) => lead.category),
    ),
    newCount: pool("new").filter((lead) => lead.is_new).length,
  };
}

const PRESENCE_WORDS: Record<Presence, string> = {
  none: "No website",
  social_only: "Social only",
  has_site: "Has website",
};
const STATUS_WORDS: Record<PlaceStatus, string> = {
  new: "New",
  contacted: "Contacted",
  meeting: "Meeting",
  won: "Won",
  lost: "Lost",
};

export type Chip = { id: Facet; label: string; value: string; clear: Partial<LeadFilters> };

/** The applied filters as removable chips, e.g. "Score ≥ 70" or "City Lisboa, Amadora". */
export function filterChips(filters: LeadFilters): Chip[] {
  const chips: Chip[] = [];
  const list = (values: string[]) => values.join(", ");
  if (filters.presence.length)
    chips.push({
      id: "presence",
      label: "Presence",
      value: list(filters.presence.map((p) => PRESENCE_WORDS[p])),
      clear: { presence: [] },
    });
  if (filters.minScore > 0)
    chips.push({ id: "score", label: "Score", value: `≥ ${filters.minScore}`, clear: { minScore: 0 } });
  if (filters.statuses.length)
    chips.push({
      id: "status",
      label: "Status",
      value: list(filters.statuses.map((s) => STATUS_WORDS[s])),
      clear: { statuses: [] },
    });
  if (filters.cities.length)
    chips.push({ id: "city", label: "City", value: list(filters.cities), clear: { cities: [] } });
  if (filters.newOnly)
    chips.push({ id: "new", label: "New in this run", value: "", clear: { newOnly: false } });
  if (filters.minRating > 0)
    chips.push({ id: "rating", label: "Rating", value: `≥ ${filters.minRating}`, clear: { minRating: 0 } });
  if (filters.minReviews > 0)
    chips.push({
      id: "reviews",
      label: "Reviews",
      value: `≥ ${filters.minReviews}`,
      clear: { minReviews: 0 },
    });
  if (filters.categories.length)
    chips.push({
      id: "category",
      label: "Category",
      value: list(filters.categories),
      clear: { categories: [] },
    });
  return chips;
}

/** Adds the value when absent, removes it when present. */
export const toggle = <T>(values: T[], value: T): T[] =>
  values.includes(value) ? values.filter((v) => v !== value) : [...values, value];

export type CameraChange = {
  /** A place card is open: its pin must stay in view. */
  cardOpen: boolean;
  /** Leads arrived or left (a live run, a filter), not merely changed status. */
  leadsChanged: boolean;
  /** The pane or sheet now covers a different part of the map. */
  insetChanged: boolean;
  /** A lead is ringed: the open one or the keyboard cursor. */
  hasCursor: boolean;
};

/**
 * How the run map's camera reacts: keep an open lead's pin in view, otherwise fit the run as leads
 * arrive. Closing a card, or the sheet shrinking after it, leaves the camera where the user looked.
 */
export function cameraMove(change: CameraChange): "reveal" | "follow" | null {
  if (change.cardOpen) return "reveal";
  if (change.leadsChanged || (change.insetChanged && !change.hasCursor)) return "follow";
  return null;
}

type PinProps = { id: number; presence: Presence; fresh: boolean };

/** Leads that can be drawn on the map, as one GeoJSON source. */
export function leadsGeoJson(leads: readonly Lead[], fresh: ReadonlySet<number> = new Set()) {
  const collection: FeatureCollection<Point, PinProps> = {
    type: "FeatureCollection",
    features: leads.flatMap((lead) =>
      lead.lat === null || lead.lng === null
        ? []
        : [
            {
              type: "Feature",
              geometry: { type: "Point", coordinates: [lead.lng, lead.lat] },
              properties: { id: lead.id, presence: lead.presence, fresh: fresh.has(lead.id) },
            },
          ],
    ),
  };
  return collection;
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
