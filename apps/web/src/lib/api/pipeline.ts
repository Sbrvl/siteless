"use client";

import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import type { Prefs } from "@/lib/prefs";
import { showToast } from "@/lib/toast";
import { appendPage, moveCards, stagesOf, type Board, type Card, type Stage } from "./board";
import { api, unwrap } from "./client";
import { refreshPlaces } from "./place-cache";

export type BoardPresence = "lead" | "none" | "social_only" | "any";
export type BoardFilters = { presence: BoardPresence; listId: number | null; q: string };

/** Cards fetched per column, first page and every next one. */
export const PAGE = 30;

export const STAGE_WORDS: Record<Stage, string> = {
  new: "New",
  contacted: "Contacted",
  meeting: "Meeting",
  won: "Won",
  lost: "Lost",
};

export const boardKeys = {
  all: ["pipeline"] as const,
  board: (filters: BoardFilters) => ["pipeline", filters] as const,
};

/** The board's query string, shared by the board, its columns and its export. */
export function boardQuery({ presence, listId, q }: BoardFilters) {
  return { presence, list_id: listId ?? undefined, q: q.trim() || undefined };
}

/** The download link for the board's places under its filters, every stage, in one format. */
export function boardExportHref(filters: BoardFilters, format: string): string {
  const params = new URLSearchParams({ format });
  for (const [key, value] of Object.entries(boardQuery(filters)))
    if (value !== undefined) params.set(key, String(value));
  return `/api/pipeline/export?${params}`;
}

/** The API's file extension per format, for when its header carries no file name. */
const EXTENSIONS: Record<Prefs["exportFormat"], string> = {
  csv: "csv",
  json: "json",
  hubspot: "hubspot.csv",
};

/**
 * The chosen places as a file. The ids ride in a POST body: a URL holds only a few hundred of them,
 * and the body has no 500-id cap. `crm: false` takes places outside the CRM too, as picked in Find.
 */
export async function exportSelection(
  ids: readonly number[],
  format: Prefs["exportFormat"],
  { crm = true }: { crm?: boolean } = {},
): Promise<{ file: Blob; name: string }> {
  const result = await api.POST("/pipeline/export", {
    params: { query: { format } },
    body: { ids: [...ids], crm },
    parseAs: "blob",
  });
  const file = unwrap(result);
  const name = /filename="([^"]+)"/.exec(result.response.headers.get("content-disposition") ?? "")?.[1];
  return { file, name: name ?? `siteless-pipeline-selection.${EXTENSIONS[format]}` };
}

/**
 * The board: five columns with counts and first cards. `loadMore(stage)` fetches that column's next
 * page after its cursor and appends it to the cached board, so moves and paging share one source.
 */
export function usePipeline(filters: BoardFilters) {
  const client = useQueryClient();
  const queryKey = boardKeys.board(filters);
  const query = useQuery({
    queryKey,
    queryFn: async () =>
      unwrap(await api.GET("/pipeline", { params: { query: { ...boardQuery(filters), limit: PAGE } } })),
    placeholderData: (previous) => previous,
  });
  const [loading, setLoading] = useState<ReadonlySet<Stage>>(new Set());

  const loadMore = useCallback(
    async function loadMore(stage: Stage) {
      const key = boardKeys.board(filters);
      const cursor = client.getQueryData<Board>(key)?.columns.find((c) => c.status === stage)?.next_cursor;
      if (!cursor || loading.has(stage)) return;
      setLoading((current) => new Set(current).add(stage));
      try {
        const page = unwrap(
          await api.GET("/pipeline/columns/{status}", {
            params: { path: { status: stage }, query: { ...boardQuery(filters), cursor, limit: PAGE } },
          }),
        );
        client.setQueryData<Board>(key, (board) => board && appendPage(board, page));
      } catch (error) {
        const reason = error instanceof Error ? error.message : String(error);
        showToast({
          message: `Could not load more ${STAGE_WORDS[stage]} places: ${reason}`,
          action: { label: "Retry", run: () => void loadMore(stage) },
        });
      } finally {
        setLoading((current) => {
          const next = new Set(current);
          next.delete(stage);
          return next;
        });
      }
    },
    [client, filters, loading],
  );

  return { ...query, loadMore, loading };
}

/** Everything else that shows a place's stage or follow-up goes stale after a change here. */
export function markPlacesStale(client: QueryClient) {
  void client.invalidateQueries({ queryKey: ["follow-ups"] });
  void client.invalidateQueries({ queryKey: ["list-places"] });
  void client.invalidateQueries({ queryKey: ["crm-leads"] });
  for (const key of [["places"], ["place"], ["leads"]])
    void client.invalidateQueries({ queryKey: key, refetchType: "none" });
}

/**
 * After a write that changes a place, its lists or its CRM membership (a list add, a call or a pitch
 * adds a place to the CRM): every place view, the board, the leads and the follow-ups refetch.
 */
export function refreshWorkedPlaces(client: QueryClient) {
  void refreshPlaces(client);
  void client.invalidateQueries({ queryKey: boardKeys.all });
  markPlacesStale(client);
}

/**
 * Place writes in flight, per query client: board moves and the map's stage, note and follow-up
 * changes reach the server one after another, in order.
 */
type WriteQueue = { tail: Promise<unknown>; writes: number; stale: boolean };
const queues = new WeakMap<QueryClient, WriteQueue>();

export function queueOf(client: QueryClient): WriteQueue {
  let queue = queues.get(client);
  if (!queue) queues.set(client, (queue = { tail: Promise.resolve(), writes: 0, stale: false }));
  return queue;
}

/**
 * Moves cards between stages on the board in view: at once, then one bulk request per stage, queued
 * behind any earlier move so the server sees them in order (2 then 3 ends on 3; Undo waits for the
 * move it undoes). A failure moves the cards back when no request committed and nothing else changed
 * since; otherwise the board is refetched once the queue is empty, so a stale snapshot is never
 * replayed. The toast offers Undo (⌘Z), which puts each card back in its own stage.
 */
export function useMoveCards(filters: BoardFilters) {
  const client = useQueryClient();

  const save = useCallback(
    async (moves: Map<number, Stage>): Promise<string | null> => {
      const queryKey = boardKeys.board(filters);
      const queue = queueOf(client);
      queue.writes += 1;
      await client.cancelQueries({ queryKey });
      const before = stagesOf(client.getQueryData<Board>(queryKey), [...moves.keys()]);
      client.setQueryData<Board>(queryKey, (board) => board && moveCards(board, moves));
      const groups = new Map<Stage, number[]>();
      for (const [id, stage] of moves) groups.set(stage, [...(groups.get(stage) ?? []), id]);
      const send = () =>
        Promise.allSettled(
          [...groups].map(async ([status, ids]) =>
            unwrap(await api.PATCH("/places", { body: { ids, status } })),
          ),
        );
      const sent = queue.tail.then(send);
      queue.tail = sent;
      try {
        const results = await sent;
        const failed = results.find((result) => result.status === "rejected");
        if (!failed) return null;
        // Put the cards back only when nothing committed and nothing else moved since; else refetch.
        if (queue.writes === 1 && results.every((result) => result.status === "rejected"))
          client.setQueryData<Board>(queryKey, (board) => board && moveCards(board, before));
        else queue.stale = true;
        // The toast names the first failure only: one message is enough to say the move did not stick.
        const error: unknown = failed.reason;
        return error instanceof Error ? error.message : String(error);
      } finally {
        queue.writes -= 1;
        if (queue.writes === 0 && queue.stale) {
          queue.stale = false;
          void client.invalidateQueries({ queryKey });
        }
        // Other filters' boards are now stale; the board in view is already right.
        void client.invalidateQueries({
          queryKey: boardKeys.all,
          predicate: (query) => JSON.stringify(query.queryKey) !== JSON.stringify(queryKey),
        });
        markPlacesStale(client);
      }
    },
    [client, filters],
  );

  return useCallback(
    async function move(cards: readonly Card[], stage: Stage): Promise<boolean> {
      const changing = cards.filter((card) => card.status !== stage);
      if (changing.length === 0) return false;
      const before = new Map(changing.map((card) => [card.id, card.status]));
      const who = changing.length === 1 ? changing[0].name : `${changing.length} places`;
      const error = await save(new Map(changing.map((card) => [card.id, stage])));
      if (error) {
        showToast({
          message: `Could not move ${who} to ${STAGE_WORDS[stage]}: ${error}`,
          action: { label: "Retry", run: () => void move(changing, stage) },
        });
        return false;
      }
      showToast({
        message: `${who} moved to ${STAGE_WORDS[stage]}`,
        action: {
          label: "Undo",
          run: async () => {
            const undoError = await save(before);
            if (undoError) showToast({ message: `Could not undo: ${undoError}` });
          },
        },
      });
      return true;
    },
    [save],
  );
}
