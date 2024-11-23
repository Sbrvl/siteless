"use client";

import { useSyncExternalStore } from "react";
import { todayIso } from "@/components/ui/calendar";

/** Milliseconds until just after the next local midnight. */
function untilMidnight(now = new Date()) {
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1);
  return next.getTime() - now.getTime();
}

/** Calls back at each local midnight, and when the tab shows again (it may have slept past one). */
function subscribe(callback: () => void) {
  let timer: ReturnType<typeof setTimeout>;
  const arm = () => {
    timer = setTimeout(() => {
      callback();
      arm();
    }, untilMidnight());
  };
  arm();
  document.addEventListener("visibilitychange", callback);
  return () => {
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", callback);
  };
}

/** The browser's local date as YYYY-MM-DD, rolling over at midnight; empty on the server, where the user's day is unknown. */
export const useToday = () => useSyncExternalStore(subscribe, todayIso, () => "");
