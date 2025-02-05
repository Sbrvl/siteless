"use client";

import { useQuery } from "@tanstack/react-query";
import { isTerminal } from "@/lib/format";
import { api, unwrap } from "./client";

export const keys = {
  health: ["health"] as const,
  plan: (niche: string, where: string) => ["plan", niche, where] as const,
  runs: ["runs"] as const,
  run: (id: string) => ["run", id] as const,
  leads: (id: string) => ["leads", id] as const,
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

export function useRun(id: string) {
  return useQuery({
    queryKey: keys.run(id),
    queryFn: async () => unwrap(await api.GET("/runs/{run_id}", { params: { path: { run_id: id } } })),
  });
}

/** Every lead of the run; filters and sort apply in the browser so they are instant. */
export function useLeads(id: string) {
  return useQuery({
    queryKey: keys.leads(id),
    queryFn: async () => unwrap(await api.GET("/runs/{run_id}/leads", { params: { path: { run_id: id } } })),
    placeholderData: (previous) => previous,
  });
}
