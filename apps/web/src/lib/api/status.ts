"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { showToast } from "@/lib/toast";
import { api, unwrap, type Lead, type PlaceStatus } from "./client";
import { keys } from "./queries";

const WORDS: Record<PlaceStatus, string> = {
  new: "New",
  contacted: "Contacted",
  meeting: "Meeting",
  won: "Won",
  lost: "Lost",
};

/** What is being saved right now, for "Marking 8 Contacted…". */
export type StatusSaving = { count: number; status: PlaceStatus } | null;

/**
 * Sets the triage status of one lead or a selection with one bulk request. The change shows at once;
 * a leads refetch that started before it is cancelled so it cannot paint the old status back; a failed
 * save rolls back. Either way the leads are refetched afterwards, so a partly failed save and any SSE
 * refetch the save cancelled are corrected from the server. The toast offers Undo (⌘Z), which puts back
 * each lead's own previous status. Resolves true when the save succeeded.
 */
export function useStatusChange(runId: string) {
  const client = useQueryClient();
  const queryKey = keys.leads(runId);
  const [saving, setSaving] = useState<StatusSaving>(null);

  const write = useCallback(
    (statuses: Map<number, PlaceStatus>) =>
      client.setQueryData<Lead[]>(queryKey, (leads) =>
        leads?.map((lead) => (statuses.has(lead.id) ? { ...lead, status: statuses.get(lead.id)! } : lead)),
      ),
    [client, queryKey],
  );

  /** Saves the statuses, one request per status; on failure every lead goes back to what it was. */
  const save = useCallback(
    async (statuses: Map<number, PlaceStatus>) => {
      await client.cancelQueries({ queryKey });
      const leads = client.getQueryData<Lead[]>(queryKey) ?? [];
      const before = new Map(leads.filter((l) => statuses.has(l.id)).map((l) => [l.id, l.status]));
      write(statuses);
      const groups = new Map<PlaceStatus, number[]>();
      for (const [id, status] of statuses) groups.set(status, [...(groups.get(status) ?? []), id]);
      try {
        await Promise.all(
          [...groups].map(async ([status, ids]) =>
            unwrap(await api.PATCH("/places", { body: { ids, status } })),
          ),
        );
        return { before, error: null };
      } catch (error) {
        write(before);
        return { before, error: error instanceof Error ? error.message : String(error) };
      } finally {
        // Cancels a refetch that started during the save (it may carry the old status) and starts a fresh one.
        void client.invalidateQueries({ queryKey });
      }
    },
    [client, queryKey, write],
  );

  const change = useCallback(
    async function mark(ids: number[], status: PlaceStatus): Promise<boolean> {
      if (ids.length === 0) return false;
      const leads = client.getQueryData<Lead[]>(queryKey);
      const who =
        ids.length === 1 ? (leads?.find((l) => l.id === ids[0])?.name ?? "1 lead") : `${ids.length} leads`;
      setSaving({ count: ids.length, status });
      const { before, error } = await save(new Map(ids.map((id) => [id, status])));
      setSaving(null);
      if (error) {
        showToast({
          message: `Could not mark ${who} ${WORDS[status]}: ${error}`,
          action: { label: "Retry", run: () => void mark(ids, status) },
        });
        return false;
      }
      showToast({
        message: `${who} marked ${WORDS[status]}`,
        action: {
          label: "Undo",
          run: async () => {
            const undo = await save(before);
            if (undo.error) showToast({ message: `Could not undo: ${undo.error}` });
          },
        },
      });
      return true;
    },
    [client, queryKey, save],
  );

  return { change, saving };
}
