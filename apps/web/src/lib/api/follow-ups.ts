"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { formatDay } from "@/components/ui/calendar";
import { showToast } from "@/lib/toast";
import { patchCard, type Board, type Card } from "./board";
import { api, unwrap } from "./client";
import type { components } from "./schema";
import { markPlacesStale } from "./pipeline";

export type Due = "overdue" | "today" | "week";
export type FollowUps = components["schemas"]["FollowUps"];

export const followUpKeys = {
  all: ["follow-ups"] as const,
  due: (due: Due, today: string) => ["follow-ups", due, today] as const,
};

/** Open places to call back in a window; `today` is the browser's local date (YYYY-MM-DD). */
export function useFollowUps(due: Due, today: string) {
  return useQuery({
    queryKey: followUpKeys.due(due, today),
    queryFn: async () => unwrap(await api.GET("/follow-ups", { params: { query: { due, today } } })),
    // The server render has no date; ask once the browser's is known.
    enabled: today !== "",
  });
}

/** Where a follow-up date stands against today: past it, on it, or later. */
export function dueState(
  date: string | null | undefined,
  today: string,
): "overdue" | "today" | "later" | null {
  if (!date) return null;
  return date < today ? "overdue" : date === today ? "today" : "later";
}

/**
 * Sets or clears (marks done) a place's follow-up date. It leaves the due lists at once, the board's
 * card shows the new date, and a failure puts this place's date back and refetches the due lists; the
 * server logs the change as activity.
 */
export function useSetFollowUp() {
  const client = useQueryClient();

  const save = useCallback(
    async (place: Card, date: string | null): Promise<string | null> => {
      await client.cancelQueries({ queryKey: followUpKeys.all });
      client.setQueriesData<FollowUps>({ queryKey: followUpKeys.all }, (list) =>
        list && list.places.some((entry) => entry.id === place.id)
          ? { ...list, count: list.count - 1, places: list.places.filter((entry) => entry.id !== place.id) }
          : list,
      );
      client.setQueriesData<Board>(
        { queryKey: ["pipeline"] },
        (board) => board && patchCard(board, place.id, { follow_up_at: date }),
      );
      try {
        unwrap(
          await api.PATCH("/places/{place_id}", {
            params: { path: { place_id: place.id } },
            body: { follow_up_at: date },
          }),
        );
        return null;
      } catch (error) {
        // Only this place goes back; the due lists are refetched below, so other changes survive.
        client.setQueriesData<Board>(
          { queryKey: ["pipeline"] },
          (board) => board && patchCard(board, place.id, { follow_up_at: place.follow_up_at ?? null }),
        );
        return error instanceof Error ? error.message : String(error);
      } finally {
        markPlacesStale(client);
      }
    },
    [client],
  );

  return useCallback(
    async function setFollowUp(place: Card, date: string | null): Promise<boolean> {
      const previous = place.follow_up_at ?? null;
      const error = await save(place, date);
      const what = date ? `${place.name}: follow up ${formatDay(date)}` : `${place.name}: follow-up done`;
      if (error) {
        showToast({
          message: `Could not save the follow-up for ${place.name}: ${error}`,
          action: { label: "Retry", run: () => void setFollowUp(place, date) },
        });
        return false;
      }
      showToast({
        message: what,
        action: {
          label: "Undo",
          run: async () => {
            const undoError = await save({ ...place, follow_up_at: date }, previous);
            if (undoError) showToast({ message: `Could not undo: ${undoError}` });
          },
        },
      });
      return true;
    },
    [save],
  );
}
