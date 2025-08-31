"use client";

import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { showToast } from "@/lib/toast";
import { api, chunksOf, unwrap, type PlaceStatus } from "./client";
import { boardKeys, markPlacesStale, queueOf } from "./pipeline";
import {
  cachedPlace,
  cancelPlaceQueries,
  patchPlaceCaches,
  previousValues,
  refreshPlaces,
  type PlaceChange,
  type PlaceChanges,
} from "./place-cache";

export const STATUS_WORDS: Record<PlaceStatus, string> = {
  new: "New",
  contacted: "Contacted",
  meeting: "Meeting",
  won: "Won",
  lost: "Lost",
};

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

/** Groups the changes so places sharing one change go in one bulk request, of at most 500 ids. */
export function bulkRequests(changes: PlaceChanges) {
  const groups = new Map<string, { change: PlaceChange; ids: number[] }>();
  for (const [id, change] of changes) {
    const key = JSON.stringify(change);
    groups.set(key, { change, ids: [...(groups.get(key)?.ids ?? []), id] });
  }
  return [...groups.values()].flatMap(({ change, ids }) =>
    chunksOf(ids).map((chunk) => ({ change, ids: chunk })),
  );
}

async function send({ change, ids }: { change: PlaceChange; ids: number[] }) {
  if (ids.length > 1) return unwrap(await api.PATCH("/places", { body: { ids, ...change } }));
  const path = { place_id: ids[0] };
  return unwrap(await api.PATCH("/places/{place_id}", { params: { path }, body: change }));
}

/**
 * Shows the changes at once in every list, the map and the card, sends them, and puts the old values
 * back if the server refuses and no newer change is in flight. Either way every place cache, the board and
 * the follow-ups are refetched afterwards. Returns the values
 * from before, for an Undo, and the error message when it failed.
 */
export async function savePlaces(client: QueryClient, changes: PlaceChanges) {
  const queue = queueOf(client);
  queue.writes += 1;
  await cancelPlaceQueries(client);
  const before = previousValues(client, changes);
  patchPlaceCaches(client, changes);
  // Behind any earlier write from the map or the board, so 2 then 3 ends on 3 and Undo follows its change.
  const sent = queue.tail.then(() => Promise.all(bulkRequests(changes).map(send)));
  queue.tail = sent.catch(() => undefined);
  try {
    await sent;
    return { before, error: null };
  } catch (error) {
    // Rolling back over a newer optimistic change would be wrong; the refetch below sets it right.
    if (queue.writes === 1) patchPlaceCaches(client, before);
    return { before, error: message(error) };
  } finally {
    queue.writes -= 1;
    void refreshPlaces(client);
    void client.invalidateQueries({ queryKey: boardKeys.all });
    markPlacesStale(client);
  }
}

/**
 * Sets the stage of one place or a selection. The toast offers Undo (also ⌘Z), which puts back each
 * place's own previous stage; a failure offers Retry. Resolves true when the save succeeded.
 */
export function useStatusChange() {
  const client = useQueryClient();
  return useCallback(
    async function mark(ids: number[], status: PlaceStatus): Promise<boolean> {
      if (ids.length === 0) return false;
      const who =
        ids.length === 1 ? (cachedPlace(client, ids[0])?.name ?? "1 place") : `${ids.length} places`;
      const { before, error } = await savePlaces(client, new Map(ids.map((id) => [id, { status }])));
      if (error) {
        showToast({
          message: `Could not mark ${who} ${STATUS_WORDS[status]}: ${error}`,
          action: { label: "Retry", run: () => void mark(ids, status) },
        });
        return false;
      }
      showToast({
        message: `${who} marked ${STATUS_WORDS[status]}`,
        action: {
          label: "Undo",
          run: async () => {
            const undo = await savePlaces(client, before);
            if (undo.error) showToast({ message: `Could not undo: ${undo.error}` });
          },
        },
      });
      return true;
    },
    [client],
  );
}

/** Saves a note or a follow-up date of one place; a failure puts the old value back and says why. */
export function usePlaceField() {
  const client = useQueryClient();
  return useCallback(
    async (id: number, change: Pick<PlaceChange, "note" | "follow_up_at">) => {
      const { error } = await savePlaces(client, new Map([[id, change]]));
      if (error) showToast({ message: `Could not save: ${error}` });
      return error === null;
    },
    [client],
  );
}
