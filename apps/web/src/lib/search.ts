export type WebPresence = "either" | "none" | "social";

export type SearchFilters = {
  presence: WebPresence;
  minReviews: number;
  minRating: number;
};

export type SearchRequest = { niche: string; where: string; filters: SearchFilters };

export const DEFAULT_FILTERS: SearchFilters = { presence: "either", minReviews: 0, minRating: 0 };

export const PRESENCE_LABELS: Record<WebPresence, string> = {
  either: "No site or social only",
  none: "No website at all",
  social: "Social page only",
};

/** The /plan URL for a search. Filters are only added when they differ from the defaults. */
export function planHref({ niche, where, filters }: SearchRequest): string {
  const params = new URLSearchParams({ niche, where });
  if (filters.presence !== DEFAULT_FILTERS.presence) params.set("presence", filters.presence);
  if (filters.minReviews > 0) params.set("minReviews", String(filters.minReviews));
  if (filters.minRating > 0) params.set("minRating", String(filters.minRating));
  return `/plan?${params}`;
}

/** Short summary shown in the Filters segment, e.g. "Any rating · 10+ reviews". */
export function describeFilters(filters: SearchFilters): string {
  const parts = [
    filters.minRating > 0 ? `${filters.minRating.toFixed(1)}+ stars` : "Any rating",
    filters.minReviews > 0 ? `${filters.minReviews}+ reviews` : "Any size",
  ];
  if (filters.presence !== "either") parts.unshift(filters.presence === "none" ? "No site" : "Social only");
  return parts.join(" · ");
}
