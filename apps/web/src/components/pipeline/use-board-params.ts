"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import type { BoardFilters, BoardPresence } from "@/lib/api/pipeline";

export type BoardView = "board" | "follow-ups";

const PRESENCES: readonly string[] = ["lead", "none", "social_only", "any"];

/** Reads the board's state from the URL, so reload, links and back and forward keep it. */
export function parseBoardParams(params: URLSearchParams): { filters: BoardFilters; view: BoardView } {
  const presence = params.get("presence") ?? "";
  const list = Number(params.get("list"));
  return {
    view: params.get("view") === "follow-ups" ? "follow-ups" : "board",
    filters: {
      presence: (PRESENCES.includes(presence) ? presence : "lead") as BoardPresence,
      listId: Number.isSafeInteger(list) && list > 0 ? list : null,
      q: params.get("q") ?? "",
    },
  };
}

/** Writes the board's state back to the URL, leaving defaults out so plain /pipeline stays plain. */
export function boardSearch({ filters, view }: { filters: BoardFilters; view: BoardView }): string {
  const params = new URLSearchParams();
  if (view !== "board") params.set("view", view);
  if (filters.q.trim()) params.set("q", filters.q.trim());
  if (filters.presence !== "lead") params.set("presence", filters.presence);
  if (filters.listId) params.set("list", String(filters.listId));
  const search = params.toString();
  return search ? `?${search}` : "";
}

export function useBoardParams() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const state = useMemo(() => parseBoardParams(new URLSearchParams(params.toString())), [params]);
  const update = useCallback(
    (change: { filters?: Partial<BoardFilters>; view?: BoardView }) => {
      const next = { view: change.view ?? state.view, filters: { ...state.filters, ...change.filters } };
      router.replace(`${pathname}${boardSearch(next)}`, { scroll: false });
    },
    [pathname, router, state],
  );
  return { ...state, update };
}
