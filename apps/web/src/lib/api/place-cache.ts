import type { QueryClient } from "@tanstack/react-query";
import type { components } from "./schema";
import type { Lead, Place } from "./client";

type PlacesPage = components["schemas"]["PlacesPage"];
type PlaceDetail = components["schemas"]["PlaceDetail"];
type CrmLead = components["schemas"]["CrmLead"];

/** The fields a user changes on a place; everything else comes from the server. */
export type PlaceChange = Partial<Pick<Place, "status" | "note" | "follow_up_at" | "crm_added_at">>;
export type PlaceChanges = Map<number, PlaceChange>;

/** Every cache that holds places: a run's leads, explorer pages, single places and the CRM's leads. */
export const PLACE_ROOTS = [["leads"], ["places"], ["place"], ["crm-leads"]] as const;

const patchRow = <T extends Place | PlaceDetail | CrmLead>(row: T, changes: PlaceChanges): T => {
  const change = changes.get(row.id);
  return change ? { ...row, ...change } : row;
};

/** Writes the changes into every cached copy of each place, so list, map and card agree at once. */
export function patchPlaceCaches(client: QueryClient, changes: PlaceChanges) {
  client.setQueriesData<Lead[]>({ queryKey: ["leads"] }, (rows) =>
    rows?.map((row) => patchRow(row, changes)),
  );
  client.setQueriesData<PlacesPage>({ queryKey: ["places"] }, (page) =>
    page ? { ...page, places: page.places.map((row) => patchRow(row, changes)) } : page,
  );
  for (const id of changes.keys())
    client.setQueryData<PlaceDetail>(["place", id], (place) => place && patchRow(place, changes));
  client.setQueryData<CrmLead[]>(["crm-leads"], (rows) => rows?.map((row) => patchRow(row, changes)));
}

/** A cached copy of the place, wherever it is, for its name and its values before a change. */
export function cachedPlace(client: QueryClient, id: number): Place | undefined {
  const detail = client.getQueryData<PlaceDetail>(["place", id]);
  if (detail) return detail;
  for (const [, rows] of client.getQueriesData<Lead[]>({ queryKey: ["leads"] })) {
    const found = rows?.find((row) => row.id === id);
    if (found) return found;
  }
  for (const [, page] of client.getQueriesData<PlacesPage>({ queryKey: ["places"] })) {
    const found = page?.places.find((row) => row.id === id);
    if (found) return found;
  }
  return client.getQueryData<CrmLead[]>(["crm-leads"])?.find((row) => row.id === id);
}

/** What each place had before a change, for the same fields: the rollback and the Undo. */
export function previousValues(client: QueryClient, changes: PlaceChanges): PlaceChanges {
  const before: PlaceChanges = new Map();
  for (const [id, change] of changes) {
    const place = cachedPlace(client, id);
    if (!place) continue;
    const fields = Object.keys(change) as (keyof PlaceChange)[];
    before.set(id, Object.fromEntries(fields.map((field) => [field, place[field]])) as PlaceChange);
  }
  return before;
}

/** Stops refetches in flight, which may carry old values, before an optimistic write. */
export const cancelPlaceQueries = (client: QueryClient) =>
  Promise.all(PLACE_ROOTS.map((queryKey) => client.cancelQueries({ queryKey })));

/** Fetches every place cache again after a write, so partial failures are corrected from the server. */
export const refreshPlaces = (client: QueryClient) =>
  Promise.all([
    ...PLACE_ROOTS.map((queryKey) => client.invalidateQueries({ queryKey })),
    client.invalidateQueries({ queryKey: ["activity"] }),
  ]);
