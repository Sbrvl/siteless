"use client";

import { useSearchParams } from "next/navigation";
import { useMemo } from "react";
import { readShell } from "@/lib/shell-url";

/**
 * The screen from the URL, as one object that only changes when the URL does. Hover and other local
 * state re-render the screen often; a fresh `pills` or `bbox` each time would rerun every filter and
 * hand the map a new places array.
 */
export function useShellState() {
  const query = useSearchParams().toString();
  return useMemo(() => readShell(new URLSearchParams(query)), [query]);
}
