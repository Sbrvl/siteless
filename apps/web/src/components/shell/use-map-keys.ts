"use client";

import { useEffect, useRef } from "react";
import { isPlainKey, isTextEntry, isTyping } from "@/lib/keyboard";
import { keyAction, type ShortcutAction } from "@/lib/shortcut-keys";

type MapKeys = {
  /** Single-key shortcuts are on (Settings can turn them off, WCAG 2.1.4); Esc always works. */
  enabled: boolean;
  onAction: (action: ShortcutAction) => boolean;
  /** Closes the card or clears the selection; false when there was nothing to close. */
  onEscape: () => boolean;
};

/** An open menu, dialog or popover owns the keyboard. */
const overlayOpen = () =>
  document.querySelector("[role=dialog],[role=alertdialog],[role=menu],[role=listbox]") !== null;

/** The map screen's keys. They never fire while typing, or inside a menu or dialog. */
export function useMapKeys({ enabled, onAction, onEscape }: MapKeys) {
  const afterG = useRef(false);
  const latest = useRef({ enabled, onAction, onEscape });
  useEffect(() => {
    latest.current = { enabled, onAction, onEscape };
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || overlayOpen()) return;
      const handlers = latest.current;
      if (event.key === "Escape") {
        // Esc in a field leaves the text alone and the card open.
        if (!isTextEntry(event.target) && handlers.onEscape()) event.preventDefault();
        return;
      }
      if (!handlers.enabled || !isPlainKey(event) || event.shiftKey) return;
      if (event.key === "Enter" && isTyping(event.target)) return;
      const next = keyAction(event.key, afterG.current);
      afterG.current = next.afterG;
      if (next.afterG) return event.preventDefault();
      if (next.action && handlers.onAction(next.action)) event.preventDefault();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);
}
