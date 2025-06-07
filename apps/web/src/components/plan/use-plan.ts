"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useMemo } from "react";
import { circleAround } from "@/components/map/geo";
import type { PlanArea } from "@/components/map/lead-map";
import { api, unwrap, type StoredPlan } from "@/lib/api/client";
import { keys } from "@/lib/api/queries";
import { formatCount } from "@/lib/format";
import { rememberShape } from "@/lib/run-shapes";
import { areaParam, runHref, type Area, type Shape } from "@/lib/shell-url";

/**
 * The circles a plan searches, labelled with the town and how many searches each gets. A plan of a
 * drawn shape has one circle, the one around the shape, and the map draws the shape instead.
 */
export function planAreas(plan: StoredPlan["plan"], shape: Shape | null = null): PlanArea[] {
  const queries = formatCount(plan.sub_niches.length, "search", "searches");
  // A plan that did not keep the area (demo mode replays a recorded city plan) still shows the shape.
  const drawn = shape && !plan.area ? [{ ...circleAround(shape), label: "", shape }] : [];
  const circles = plan.cities.flatMap((city) =>
    city.lat != null && city.lng != null
      ? [
          {
            lat: city.lat,
            lng: city.lng,
            radius_km: city.radius_km ?? 8,
            label: `${city.name}\n${queries}`,
            ...(plan.area && shape && { shape }),
          },
        ]
      : [],
  );
  return [...circles, ...drawn];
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

export type PlanRequest = { niche: string; where: string; area: Area | null; shape: Shape | null };

/** The plan for a trade in a named place or a circle on the map, and the button that starts it. */
export function usePlan({ niche, where, area, shape }: PlanRequest, enabled: boolean) {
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
      // The run screen opens on this queued run: a demo run can end before its first fetch lands,
      // and the progress card must still show that the search started.
      client.setQueryData(keys.run(run.id), run);
      if (shape) rememberShape(run.id, shape);
      void client.invalidateQueries({ queryKey: keys.runs });
      router.push(runHref(run.id, shape));
    },
  });
  const settled = plan.data !== undefined && !plan.isFetching;
  const areas = useMemo(
    () => (settled && plan.data ? planAreas(plan.data.plan, shape) : []),
    [settled, plan.data, shape],
  );
  return { plan, start, settled, areas };
}
