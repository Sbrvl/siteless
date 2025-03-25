"use client";

import type { PlaceStatus } from "@/lib/api/client";
import type { ShortcutAction } from "@/lib/shortcut-keys";

type ShortcutTargets = {
  /** The open place, or the one j/k moved to. */
  target: number | null;
  cardOpen: boolean;
  pickedIds: number[];
  step: (by: 1 | -1) => void;
  open: () => boolean;
  mark: (ids: number[], status: PlaceStatus) => unknown;
  save: (ids: number[]) => unknown;
  select: (id: number | null) => void;
  exportNow: (ids: number[]) => void;
  go: (to: "/" | "/pipeline" | "/lists") => void;
};

/**
 * What each map key does. Stage and Save act on the selected places when there are some, otherwise
 * on the open or highlighted one. Returns whether the key was used.
 */
export function shortcutHandler(targets: ShortcutTargets) {
  return (action: ShortcutAction): boolean => {
    const { target, cardOpen, pickedIds } = targets;
    const ids = pickedIds.length ? pickedIds : target !== null ? [target] : [];
    switch (action.type) {
      case "step":
        targets.step(action.by);
        return true;
      case "open":
        return targets.open();
      case "status":
        if (!ids.length) return false;
        void targets.mark(ids, action.status);
        return true;
      case "save":
        if (!ids.length) return false;
        targets.save(ids);
        return true;
      case "followUp": {
        const button = cardOpen ? document.querySelector<HTMLElement>("[data-follow-up] button") : null;
        button?.click();
        return button !== null;
      }
      case "select":
        targets.select(target);
        return true;
      case "export":
        // Like the bulk bar's Export, the one control it stands for: nothing selected, nothing to export.
        if (pickedIds.length === 0) return false;
        targets.exportNow(pickedIds);
        return true;
      case "go":
        targets.go(action.to);
        return true;
    }
  };
}
