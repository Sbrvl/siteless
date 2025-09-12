"use client";

import { useInfiniteQuery, useQuery, useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { useCallback } from "react";
import { showToast } from "@/lib/toast";
import { api, ApiError, apiErrorMessage, chunksOf, unwrap } from "./client";
import { refreshWorkedPlaces } from "./pipeline";
import type { components } from "./schema";

type Schemas = components["schemas"];
export type PlaceList = Schemas["PlaceList"];
export type PlacesPage = Schemas["PlacesPage"];

export const listKeys = {
  all: ["lists"] as const,
  one: (id: number) => ["lists", id] as const,
  places: (id: number) => ["list-places", id] as const,
};

/** Places of a list fetched per page, by name. */
export const LIST_PAGE = 100;

/** Every saved list, by name. */
export function useLists() {
  return useQuery({
    queryKey: listKeys.all,
    queryFn: async () => unwrap(await api.GET("/lists")),
    select: (lists) => [...lists].sort((a, b) => a.name.localeCompare(b.name)),
  });
}

export function useList(id: number) {
  return useQuery({
    queryKey: listKeys.one(id),
    queryFn: async () => unwrap(await api.GET("/lists/{list_id}", { params: { path: { list_id: id } } })),
  });
}

/** The list's places, whatever their presence, paged by name. */
export function useListPlaces(id: number) {
  return useInfiniteQuery({
    queryKey: listKeys.places(id),
    queryFn: async ({ pageParam }) =>
      unwrap(
        await api.GET("/places", {
          params: {
            query: { list_id: id, presence: "any", sort: "name", limit: LIST_PAGE, cursor: pageParam },
          },
        }),
      ),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => page.next_cursor ?? undefined,
  });
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));
const places = (count: number) => `${count} ${count === 1 ? "place" : "places"}`;

/** Create, rename and delete lists; each refreshes the lists everywhere. Errors are thrown with the API's words. */
export function useListActions() {
  const client = useQueryClient();
  const refresh = useCallback(() => client.invalidateQueries({ queryKey: listKeys.all }), [client]);

  const create = useCallback(
    async (name: string) => {
      const list = unwrap(await api.POST("/lists", { body: { name } }));
      await refresh();
      return list;
    },
    [refresh],
  );
  const rename = useCallback(
    async (id: number, name: string) => {
      const list = unwrap(
        await api.PATCH("/lists/{list_id}", { params: { path: { list_id: id } }, body: { name } }),
      );
      await refresh();
      return list;
    },
    [refresh],
  );
  const remove = useCallback(
    async (id: number) => {
      const { error, response } = await api.DELETE("/lists/{list_id}", { params: { path: { list_id: id } } });
      // 204 has no body, so unwrap (which wants data) does not apply.
      if (!response.ok) throw new ApiError(apiErrorMessage(error, response.status), response.status);
      client.removeQueries({ queryKey: listKeys.one(id) });
      client.removeQueries({ queryKey: listKeys.places(id) });
      await refresh();
    },
    [client, refresh],
  );
  return { create, rename, remove };
}

/**
 * Adds or removes places on a list, with a toast that undoes exactly the places that changed.
 * Removing takes the rows away at once and puts them back if the request fails.
 */
export function useListMembership() {
  const client = useQueryClient();

  const call = useCallback(
    async (list: PlaceList, ids: number[], action: "add" | "remove") => {
      const path = action === "add" ? "/lists/{list_id}/places" : "/lists/{list_id}/places/remove";
      const changed: number[] = [];
      try {
        for (const chunk of chunksOf(ids)) {
          const body = { ids: chunk };
          changed.push(
            ...unwrap(await api.POST(path, { params: { path: { list_id: list.id } }, body })).changed,
          );
        }
      } finally {
        // A list add puts places in the CRM and changes their lists, so the leads and the board go stale too.
        void client.invalidateQueries({ queryKey: listKeys.all });
        refreshWorkedPlaces(client);
      }
      return { changed };
    },
    [client],
  );

  const add = useCallback(
    async function add(list: PlaceList, ids: number[]): Promise<boolean> {
      try {
        const { changed } = await call(list, ids, "add");
        if (changed.length === 0) {
          showToast({ message: `Already on ${list.name}` });
          return true;
        }
        showToast({
          message: `Added ${places(changed.length)} to ${list.name}`,
          action: { label: "Undo", run: () => void call(list, changed, "remove").catch(undoFailed) },
        });
        return true;
      } catch (error) {
        showToast({
          message: `Could not add to ${list.name}: ${message(error)}`,
          action: { label: "Retry", run: () => void add(list, ids) },
        });
        return false;
      }
    },
    [call],
  );

  const remove = useCallback(
    async function remove(list: PlaceList, ids: number[]): Promise<boolean> {
      const key = listKeys.places(list.id);
      await client.cancelQueries({ queryKey: key });
      const before = client.getQueryData<InfiniteData<PlacesPage>>(key);
      const gone = new Set(ids);
      client.setQueryData<InfiniteData<PlacesPage>>(
        key,
        (data) =>
          data && {
            ...data,
            pages: data.pages.map((page) => ({
              ...page,
              places: page.places.filter((p) => !gone.has(p.id)),
            })),
          },
      );
      try {
        const { changed } = await call(list, ids, "remove");
        showToast({
          message: `Removed ${places(changed.length)} from ${list.name}`,
          action: { label: "Undo", run: () => void call(list, changed, "add").catch(undoFailed) },
        });
        return true;
      } catch (error) {
        client.setQueryData(key, before);
        showToast({
          message: `Could not remove from ${list.name}: ${message(error)}`,
          action: { label: "Retry", run: () => void remove(list, ids) },
        });
        return false;
      }
    },
    [call, client],
  );

  return { add, remove };
}

function undoFailed(error: unknown) {
  showToast({ message: `Could not undo: ${message(error)}` });
}

/** The download link for a list in one format. */
export const listExportHref = (id: number, format: string) =>
  `/api/lists/${id}/export?${new URLSearchParams({ format })}`;
