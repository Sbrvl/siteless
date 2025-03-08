"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import type { PlanArea } from "@/components/map/lead-map";
import { api, unwrap, type StoredPlan } from "@/lib/api/client";
import { keys } from "@/lib/api/queries";
import { formatCount } from "@/lib/format";
import { areaParam, runHref, type Area } from "@/lib/shell-url";

/** The circles a plan searches, labelled with the town and how many searches each gets. */
export function planAreas(plan: StoredPlan["plan"]): PlanArea[] {
  const queries = formatCount(plan.sub_niches.length, "search", "searches");
  return plan.cities.flatMap((city) =>
    city.lat != null && city.lng != null
      ? [{ lat: city.lat, lng: city.lng, radius_km: city.radius_km ?? 8, label: `${city.name}\n${queries}` }]
      : [],
  );
}

/**
 * Whether Start run is busy for this plan: being started, or started and on its way to the run. The
 * mutation outlives the plan (the panel stays mounted), so a later plan must not inherit its state.
 */
export function startingPlan(
  start: { isPending: boolean; isSuccess: boolean; variables: string | undefined },
  planId: string,
): boolean {
  return (start.isPending || start.isSuccess) && start.variables === planId;
}

export type PlanRequest = { niche: string; where: string; area: Area | null };

/** The plan for a trade in a named place or a circle on the map, and the button that starts it. */
export function usePlan({ niche, where, area }: PlanRequest, enabled: boolean) {
  const router = useRouter();
  const client = useQueryClient();
  const target = area ? areaParam(area) : where;
  const plan = useQuery({
    queryKey: keys.plan(niche, target),
    queryFn: async () =>
      unwrap(await api.POST("/plans", { body: area ? { niche, area } : { niche, region: where } })),
    enabled: enabled && Boolean(niche && target),
    staleTime: Infinity,
    retry: false,
  });
  const start = useMutation({
    mutationFn: async (planId: string) => unwrap(await api.POST("/runs", { body: { plan_id: planId } })),
    onSuccess: (run) => {
      void client.invalidateQueries({ queryKey: keys.runs });
      router.push(runHref(run.id));
    },
  });
  const settled = plan.data !== undefined && !plan.isFetching;
  const areas = useMemo<PlanArea[]>(() => {
    if (!settled || !plan.data) return [];
    const queries = formatCount(plan.data.plan.sub_niches.length, "search", "searches");
    return plan.data.plan.cities.flatMap((city) =>
      city.lat != null && city.lng != null
        ? [
            {
              lat: city.lat,
              lng: city.lng,
              radius_km: city.radius_km ?? 8,
              label: `${city.name}\n${queries}`,
            },
          ]
        : [],
    );
  }, [settled, plan.data]);
  return { plan, start, settled, areas };
}
