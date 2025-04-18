"use client";

import { Button } from "@/components/ui/button";
import type { DrawTool } from "./use-draw";

type DrawHintProps = {
  tool: DrawTool;
  corners: number;
  onFinish: () => void;
  onUndo: () => void;
  onCancel: () => void;
};

/**
 * What to do while drawing, over the top of the map, with a button for each key (Enter, Backspace,
 * Escape) so touch and keyboard users can finish, take back a corner or cancel.
 */
export function DrawHint({ tool, corners, onFinish, onUndo, onCancel }: DrawHintProps) {
  const text =
    tool === "circle"
      ? "Press at the centre and drag outwards."
      : corners < 3
        ? "Click or tap each corner of the area."
        : "Close it on the first corner, or Finish.";
  return (
    <div role="group" aria-label="Drawing an area" className="map-hint">
      <p role="status" className="m-0 px-2">
        {text}
      </p>
      {tool === "shape" && (
        <>
          <Button
            size="sm"
            variant="quiet"
            onClick={onUndo}
            disabled={corners === 0}
            aria-keyshortcuts="Backspace"
          >
            Undo
          </Button>
          <Button size="sm" onClick={onFinish} disabled={corners < 3} aria-keyshortcuts="Enter">
            Finish
          </Button>
        </>
      )}
      <Button size="sm" variant="quiet" onClick={onCancel} aria-keyshortcuts="Escape">
        Cancel
      </Button>
    </div>
  );
}
