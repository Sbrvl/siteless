"use client";

import { useQuery } from "@tanstack/react-query";
import { api, unwrap } from "./client";

export const keys = {
  health: ["health"] as const,
  plan: (niche: string, where: string) => ["plan", niche, where] as const,
  runs: ["runs"] as const,
  run: (id: string) => ["run", id] as const,
  leads: (id: string) => ["leads", id] as const,
};

/** Demo or live mode, and which keys the server has. */
export function useHealth() {
  return useQuery({
    queryKey: keys.health,
    queryFn: async () => unwrap(await api.GET("/health")),
    staleTime: 60_000,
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
