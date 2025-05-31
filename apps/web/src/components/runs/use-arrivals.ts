"use client";

import { useEffect, useRef, useState } from "react";
import type { Lead } from "@/lib/api/client";

export const ARRIVAL_MS = 5000;

/**
 * Leads that appeared since the last fetch, remembered for five seconds for the arrival bar and halo.
 * Each batch keeps its own timer until it fires, so a later refetch cannot cancel an earlier expiry.
 */
export function useArrivals(leads: Lead[] | undefined) {
  const seen = useRef<Set<number> | null>(null);
  const timers = useRef(new Set<ReturnType<typeof setTimeout>>());
  const [arrived, setArrived] = useState<ReadonlySet<number>>(new Set());

  useEffect(() => {
    const pending = timers.current;
    return () => pending.forEach(clearTimeout);
  }, []);

  useEffect(() => {
    if (!leads) return;
    if (seen.current === null) {
      seen.current = new Set(leads.map((lead) => lead.id));
      return;
    }
    const fresh = leads.filter((lead) => !seen.current!.has(lead.id)).map((lead) => lead.id);
    if (fresh.length === 0) return;
    for (const id of fresh) seen.current.add(id);
    setArrived((current) => new Set([...current, ...fresh]));
    const timer = setTimeout(() => {
      timers.current.delete(timer);
      setArrived((current) => new Set([...current].filter((id) => !fresh.includes(id))));
    }, ARRIVAL_MS);
    timers.current.add(timer);
  }, [leads]);

  return arrived;
}
