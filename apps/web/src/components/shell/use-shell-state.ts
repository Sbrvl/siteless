"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useMemo } from "react";
import { hrefWith, readShell } from "@/lib/shell-url";
import type { Navigate } from "./use-map-selection";

/**
 * The screen from the URL, as one object that only changes when the URL does. Hover and other local
 * state re-render the screen often; a fresh `pills` or `bbox` each time would rerun every filter and
 * hand the map a new places array.
 */
export function useShellState() {
  const query = useSearchParams().toString();
  return useMemo(() => readShell(new URLSearchParams(query)), [query]);
}

/** Changes some URL parameters (null removes one), pushing a history entry or replacing the current one. */
export function useNavigate(): Navigate {
  const router = useRouter();
  return useCallback(
    (change, how = "push") =>
      router[how](hrefWith(new URLSearchParams(window.location.search), change), { scroll: false }),
    [router],
  );
}
