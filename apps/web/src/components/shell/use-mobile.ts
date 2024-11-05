"use client";

import { useSyncExternalStore } from "react";

const MOBILE = "(max-width: 760px)";

const subscribe = (listener: () => void) => {
  const query = window.matchMedia(MOBILE);
  query.addEventListener("change", listener);
  return () => query.removeEventListener("change", listener);
};

/** True below 760 px, where the panel becomes a bottom sheet. The server assumes desktop. */
export const useIsMobile = () =>
  useSyncExternalStore(
    subscribe,
    () => window.matchMedia(MOBILE).matches,
    () => false,
  );
