"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import type { BoardFilters, BoardPresence } from "@/lib/api/pipeline";

const PRESENCES: readonly string[] = ["lead", "none", "social_only", "any"];

/** Every place in the CRM was added on purpose, so the board shows them all unless asked. */
export const DEFAULT_FILTERS: BoardFilters = { presence: "any", listId: null, q: "" };

/** Reads the board's filters from the URL, so reload, links and back and forward keep them. */
export function parseBoardParams(params: URLSearchParams): BoardFilters {
  const presence = params.get("presence") ?? "";
  const list = Number(params.get("list"));
  return {
    presence: (PRESENCES.includes(presence) ? presence : DEFAULT_FILTERS.presence) as BoardPresence,
    listId: Number.isSafeInteger(list) && list > 0 ? list : null,
    q: params.get("q") ?? "",
  };
}

/** Writes the filters back to the URL, leaving defaults out so a plain board URL stays plain. */
export function boardSearch(filters: BoardFilters): string {
  const params = new URLSearchParams();
  if (filters.q.trim()) params.set("q", filters.q.trim());
  if (filters.presence !== DEFAULT_FILTERS.presence) params.set("presence", filters.presence);
  if (filters.listId) params.set("list", String(filters.listId));
  const search = params.toString();
  return search ? `?${search}` : "";
}

export function useBoardParams() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const filters = useMemo(() => parseBoardParams(new URLSearchParams(params.toString())), [params]);
  const update = useCallback(
    (change: Partial<BoardFilters>) =>
      router.replace(`${pathname}${boardSearch({ ...filters, ...change })}`, { scroll: false }),
    [pathname, router, filters],
  );
  return { filters, update };
}
