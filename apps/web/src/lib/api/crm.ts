"use client";

import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { showToast } from "@/lib/toast";
import { api, chunksOf, unwrap } from "./client";
import { boardKeys, markPlacesStale } from "./pipeline";
import { cachedPlace, patchPlaceCaches, refreshPlaces } from "./place-cache";

export const crmKeys = { leads: ["crm-leads"] as const };

/** Every place in the CRM, with its lists and latest activity (D26). */
export function useCrmLeads() {
  return useQuery({
    queryKey: crmKeys.leads,
    queryFn: async () => unwrap(await api.GET("/crm/leads")),
  });
}

async function send(ids: number[], in_crm: boolean) {
  if (ids.length === 1)
    return unwrap(
      await api.PATCH("/places/{place_id}", { params: { path: { place_id: ids[0] } }, body: { in_crm } }),
    );
  for (const chunk of chunksOf(ids)) unwrap(await api.PATCH("/places", { body: { ids: chunk, in_crm } }));
}

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

async function setMembership(client: QueryClient, ids: number[], inCrm: boolean): Promise<string | null> {
  const added = inCrm ? new Date().toISOString() : null;
  patchPlaceCaches(client, new Map(ids.map((id) => [id, { crm_added_at: added }])));
  try {
    await send(ids, inCrm);
    return null;
  } catch (error) {
    return message(error);
  } finally {
    void refreshPlaces(client);
    void client.invalidateQueries({ queryKey: boardKeys.all });
    markPlacesStale(client);
  }
}

/**
 * Adds places to the CRM or takes one out, at once in every list and card, with Undo. Adding a place
 * that is already in keeps it as it was.
 */
export function useCrmMembership() {
  const client = useQueryClient();
  const who = useCallback(
    (ids: number[]) =>
      ids.length === 1 ? (cachedPlace(client, ids[0])?.name ?? "1 place") : `${ids.length} places`,
    [client],
  );

  const add = useCallback(
    async function add(ids: number[]): Promise<boolean> {
      if (ids.length === 0) return false;
      const fresh = ids.filter((id) => !cachedPlace(client, id)?.crm_added_at);
      const error = await setMembership(client, ids, true);
      if (error) {
        showToast({
          message: `Could not add ${who(ids)} to the CRM: ${error}`,
          action: { label: "Retry", run: () => void add(ids) },
        });
        return false;
      }
      showToast({
        message: `${who(ids)} added to the CRM`,
        action: fresh.length
          ? { label: "Undo", run: async () => void (await setMembership(client, fresh, false)) }
          : undefined,
      });
      return true;
    },
    [client, who],
  );

  const remove = useCallback(
    async function remove(id: number): Promise<boolean> {
      const name = who([id]);
      const error = await setMembership(client, [id], false);
      if (error) {
        showToast({ message: `Could not take ${name} out of the CRM: ${error}` });
        return false;
      }
      showToast({
        message: `${name} taken out of the CRM`,
        action: { label: "Undo", run: async () => void (await setMembership(client, [id], true)) },
      });
      return true;
    },
    [client, who],
  );

  return { add, remove };
}
