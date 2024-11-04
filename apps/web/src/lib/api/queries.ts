"use client";

import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { isTerminal } from "@/lib/format";
import type { Bbox } from "@/lib/shell-url";
import { api, unwrap } from "./client";
import type { components } from "./schema";

export type CallOutcome = components["schemas"]["CallOutcome"];

export const keys = {
  health: ["health"] as const,
  plan: (niche: string, where: string) => ["plan", niche, where] as const,
  runs: ["runs"] as const,
  run: (id: string) => ["run", id] as const,
  leads: (id: string) => ["leads", id] as const,
  places: (bbox: string | null) => ["places", bbox] as const,
  place: (id: number) => ["place", id] as const,
  activity: (id: number) => ["activity", id] as const,
  lists: ["lists"] as const,
};

/** Demo or live mode, and which keys the server has. */
export function useHealth() {
  return useQuery({
    queryKey: keys.health,
    queryFn: async () => unwrap(await api.GET("/health")),
    staleTime: 60_000,
  });
}

/** Every run, newest first; polls while one is still going so statuses and the live chip stay current. */
export function useRuns() {
  return useQuery({
    queryKey: keys.runs,
    queryFn: async () => unwrap(await api.GET("/runs", { params: { query: { limit: 200 } } })),
    refetchInterval: (query) => (query.state.data?.some((run) => !isTerminal(run.status)) ? 3000 : false),
  });
}

export function useRun(id: string | null) {
  return useQuery({
    queryKey: keys.run(id ?? ""),
    queryFn: async () => unwrap(await api.GET("/runs/{run_id}", { params: { path: { run_id: id ?? "" } } })),
    enabled: id !== null,
  });
}

/** Every lead of the run; pills and sort apply in the browser so they are instant. */
export function useLeads(id: string | null) {
  return useQuery({
    queryKey: keys.leads(id ?? ""),
    queryFn: async () =>
      unwrap(await api.GET("/runs/{run_id}/leads", { params: { path: { run_id: id ?? "" } } })),
    enabled: id !== null,
    placeholderData: keepPreviousData,
  });
}

/**
 * The best 500 leads from every run in the viewport (everywhere before the user has moved the map),
 * with counts by presence and stage. The stage filter applies in the browser, so the counts stay
 * whole. The previous page stays on screen while the next one loads.
 */
export const PLACES_LIMIT = 500;

export function usePlaces(bbox: Bbox | null, enabled = true) {
  const box = bbox ? bbox.join(",") : null;
  return useQuery({
    queryKey: keys.places(box),
    queryFn: async () =>
      unwrap(await api.GET("/places", { params: { query: { bbox: box, limit: PLACES_LIMIT } } })),
    enabled,
    placeholderData: keepPreviousData,
  });
}

/** Everything known about one place, and the runs that found it. */
export function usePlace(id: number | null) {
  return useQuery({
    queryKey: keys.place(id ?? 0),
    queryFn: async () =>
      unwrap(await api.GET("/places/{place_id}", { params: { path: { place_id: id ?? 0 } } })),
    enabled: id !== null,
  });
}

/** A place's history, newest first, a page at a time. */
export function useActivity(id: number) {
  return useInfiniteQuery({
    queryKey: keys.activity(id),
    queryFn: async ({ pageParam }) =>
      unwrap(
        await api.GET("/places/{place_id}/activity", {
          params: { path: { place_id: id }, query: { cursor: pageParam } },
        }),
      ),
    initialPageParam: null as number | null,
    getNextPageParam: (page) => page.next_cursor,
  });
}

export function useLogCall(id: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async (call: { outcome: CallOutcome; note: string }) =>
      unwrap(
        await api.POST("/places/{place_id}/activity", {
          params: { path: { place_id: id } },
          body: { kind: "call", ...call },
        }),
      ),
    onSuccess: () => client.invalidateQueries({ queryKey: keys.activity(id) }),
  });
}

export function useLists() {
  return useQuery({ queryKey: keys.lists, queryFn: async () => unwrap(await api.GET("/lists")) });
}

/** Adds places to a list, or to a new list made with the given name first. */
export function useAddToList() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ ids, list }: { ids: number[]; list: number | { name: string } }) => {
      const listId = typeof list === "number" ? list : unwrap(await api.POST("/lists", { body: list })).id;
      const path = { list_id: listId };
      return unwrap(await api.POST("/lists/{list_id}/places", { params: { path }, body: { ids } }));
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: keys.lists });
      void client.invalidateQueries({ queryKey: ["activity"] });
    },
  });
}
