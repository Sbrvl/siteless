export type WebPresence = "either" | "none" | "social";

export type SearchFilters = {
  presence: WebPresence;
  minReviews: number;
  minRating: number;
};

export type SearchRequest = { niche: string; where: string; filters?: SearchFilters };

export const DEFAULT_FILTERS: SearchFilters = { presence: "either", minReviews: 0, minRating: 0 };

export const PRESENCE_LABELS: Record<WebPresence, string> = {
  either: "No site or social only",
  none: "No website at all",
  social: "Social page only",
};

/** Filters as query parameters, only where they differ from the defaults. */
export function addFilters(params: URLSearchParams, filters: SearchFilters): URLSearchParams {
  if (filters.presence !== DEFAULT_FILTERS.presence) params.set("presence", filters.presence);
  if (filters.minReviews > 0) params.set("minReviews", String(filters.minReviews));
  if (filters.minRating > 0) params.set("minRating", String(filters.minRating));
  return params;
}

export const hasFilters = (filters: SearchFilters) => addFilters(new URLSearchParams(), filters).size > 0;

/** The /plan URL for a search; filters, when given, carry on to the run's leads. */
export function planHref({ niche, where, filters = DEFAULT_FILTERS }: SearchRequest): string {
  return `/plan?${addFilters(new URLSearchParams({ niche, where }), filters)}`;
}

/** The run page, with the search's filters carried over to its lead list. */
export function runHref(id: string, filters: SearchFilters): string {
  const query = addFilters(new URLSearchParams(), filters).toString();
  return `/runs/${id}${query ? `?${query}` : ""}`;
}

type Query = Record<string, string | string[] | undefined>;

/** Filters from a page's search params; anything missing or malformed falls back to the default. */
export function parseFilters(query: Query): SearchFilters {
  const get = (key: string) => [query[key]].flat()[0] ?? "";
  const presence = get("presence") as WebPresence;
  const minReviews = Number.parseInt(get("minReviews"), 10);
  const minRating = Number(get("minRating"));
  return {
    presence: Object.hasOwn(PRESENCE_LABELS, presence) ? presence : DEFAULT_FILTERS.presence,
    minReviews: minReviews > 0 ? minReviews : 0,
    minRating: minRating > 0 && minRating <= 5 ? minRating : 0,
  };
}

/** Short summary of the filters a plan carries to its run, e.g. "No site · Any rating · 10+ reviews". */
export function describeFilters(filters: SearchFilters): string {
  const parts = [
    filters.minRating > 0 ? `${filters.minRating.toFixed(1)}+ stars` : "Any rating",
    filters.minReviews > 0 ? `${filters.minReviews}+ reviews` : "Any size",
  ];
  if (filters.presence !== "either") parts.unshift(filters.presence === "none" ? "No site" : "Social only");
  return parts.join(" · ");
}
