"use client";

import { useRef } from "react";

/**
 * Remembers what had focus when a Radix dialog opened and puts focus back there on close. Radix
 * only does this for its own Trigger; siteless opens dialogs from shortcuts and menus too.
 */
export function useReturnFocus() {
  const opener = useRef<HTMLElement | null>(null);
  return {
    onOpenAutoFocus: () => {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    },
    onCloseAutoFocus: (event: Event) => {
      if (opener.current?.isConnected) {
        event.preventDefault();
        opener.current.focus();
      }
    },
  };
}
