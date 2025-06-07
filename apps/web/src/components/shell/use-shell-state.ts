"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo } from "react";
import { shapeOf } from "@/lib/run-shapes";
import { hrefWith, readShell, shapeParam } from "@/lib/shell-url";
import type { Navigate } from "./use-map-selection";

/**
 * The screen from the URL, as one object that only changes when the URL does. Hover and other local
 * state re-render the screen often; a fresh `pills` or `bbox` each time would rerun every filter and
 * hand the map a new places array.
 */
export function useShellState() {
  const query = useSearchParams().toString();
  const state = useMemo(() => readShell(new URLSearchParams(query)), [query]);
  const navigate = useNavigate();
  // A run link without its shape (an old /runs/ link) gets the shape this browser drew it as.
  useEffect(() => {
    const shape = state.run && !state.shape ? shapeOf(state.run) : null;
    if (shape) navigate({ shape: shapeParam(shape) }, "replace");
  }, [state, navigate]);
  return state;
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
