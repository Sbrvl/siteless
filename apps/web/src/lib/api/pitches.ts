import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError, unwrap } from "./client";
import { refreshWorkedPlaces } from "./pipeline";
import type { components } from "./schema";

export type Pitch = components["schemas"]["StoredPitch"];
export type Channel = Pitch["channel"];

export const pitchKey = (placeId: number, channel: Channel) => ["pitch", placeId, channel] as const;

/** The latest pitch for the place on a channel, or null when none is drafted yet (the API's 404). */
export function usePitch(placeId: number, channel: Channel, enabled = true) {
  return useQuery({
    queryKey: pitchKey(placeId, channel),
    enabled,
    queryFn: async (): Promise<Pitch | null> => {
      try {
        return unwrap(
          await api.GET("/places/{place_id}/pitch", {
            params: { path: { place_id: placeId }, query: { channel } },
          }),
        );
      } catch (error) {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      }
    },
  });
}

/** Draft (or redraft) a pitch; it replaces the channel's previous one. A null language means the plan's. */
export function useDraftPitch(placeId: number) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: async ({ channel, language }: { channel: Channel; language: string | null }) =>
      unwrap(
        await api.POST("/places/{place_id}/pitch", {
          params: { path: { place_id: placeId } },
          body: language ? { channel, language } : { channel },
        }),
      ),
    onSuccess: (pitch) => {
      client.setQueryData(pitchKey(placeId, pitch.channel), pitch);
      // Drafting a pitch adds the place to the CRM (D26).
      refreshWorkedPlaces(client);
    },
  });
}

/** A mailto: link that opens the email draft in the user's mail app; the recipient is left to them. */
export function mailtoHref(pitch: Pick<Pitch, "subject" | "body">): string {
  const query = new URLSearchParams({ subject: pitch.subject, body: pitch.body }).toString();
  // URLSearchParams writes spaces as "+", which mail apps show literally; mailto wants %20.
  return `mailto:?${query.replaceAll("+", "%20")}`;
}
