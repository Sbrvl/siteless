"use client";

import {
  keepPreviousData,
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useCallback } from "react";
import { isTerminal } from "@/lib/format";
import { insideShape } from "@/lib/results";
import type { Bbox, Shape } from "@/lib/shell-url";
import { api, unwrap, type Lead, type PlaceStatus } from "./client";
import type { components } from "./schema";

export type CallOutcome = components["schemas"]["CallOutcome"];

export const keys = {
  health: ["health"] as const,
  plan: (niche: string, where: string) => ["plan", niche, where] as const,
  runs: ["runs"] as const,
  run: (id: string) => ["run", id] as const,
  leads: (id: string) => ["leads", id] as const,
  places: (bbox: string | null, status: string | null) => ["places", bbox, status] as const,
  place: (id: number) => ["place", id] as const,
  activity: (id: number) => ["activity", id] as const,
};

/** Demo or live mode, which keys the server has, and whether the city database is loaded. */
export function useHealth() {
  return useQuery({
    queryKey: keys.health,
    queryFn: async () => unwrap(await api.GET("/health")),
    staleTime: 60_000,
    // The city database loads in the background on first start; follow it until it is ready.
    refetchInterval: (query) => (query.state.data?.gazetteer.state === "loading" ? 5_000 : false),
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

/**
 * Every lead of the run, inside the shape it was drawn as if any; pills and sort apply in the
 * browser so they are instant.
 */
export function useLeads(id: string | null, shape: Shape | null = null) {
  const select = useCallback((leads: Lead[]) => (shape ? insideShape(leads, shape) : leads), [shape]);
  return useQuery({
    select,
    queryKey: keys.leads(id ?? ""),
    queryFn: async () =>
      unwrap(await api.GET("/runs/{run_id}/leads", { params: { path: { run_id: id ?? "" } } })),
    // No placeholder: another run's places must not show under this run's header while it loads.
    enabled: id !== null,
  });
}

/**
 * The best 500 leads from every run in the viewport (everywhere before the user has moved the map),
 * of one stage when a stage is picked, with counts by presence and stage for the same filters. The
 * previous page stays on screen while the next one loads; a superseded request is cancelled.
 */
export const PLACES_LIMIT = 500;

export function usePlaces(bbox: Bbox | null, status: PlaceStatus | null, enabled = true) {
  const box = bbox ? bbox.join(",") : null;
  return useQuery({
    queryKey: keys.places(box, status),
    queryFn: async ({ signal }) =>
      unwrap(
        await api.GET("/places", {
          params: { query: { bbox: box, status, limit: PLACES_LIMIT } },
          signal,
        }),
      ),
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
