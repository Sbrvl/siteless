"use client";

import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import type { ReactElement, ReactNode } from "react";
import { Kbd } from "./kbd";

type TooltipProps = {
  content: ReactNode;
  /** A key that does the same thing, shown after the text, e.g. "/". */
  shortcut?: string;
  side?: "top" | "right" | "bottom" | "left";
  children: ReactElement;
};

/**
 * A short ink label on hover and keyboard focus. It names a control, never holds the only copy of
 * information, and carries its own provider so it works anywhere without app wiring.
 */
export function Tooltip({ content, shortcut, side = "bottom", children }: TooltipProps) {
  return (
    <TooltipPrimitive.Provider delayDuration={400} skipDelayDuration={200}>
      <TooltipPrimitive.Root>
        <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
        <TooltipPrimitive.Portal>
          <TooltipPrimitive.Content
            side={side}
            sideOffset={6}
            collisionPadding={8}
            className="z-(--z-tooltip) flex animate-enter items-center gap-1.5 rounded-md bg-ink px-2 py-1 text-xs font-medium text-on-ink shadow-1"
          >
            {content}
            {shortcut && <Kbd>{shortcut}</Kbd>}
          </TooltipPrimitive.Content>
        </TooltipPrimitive.Portal>
      </TooltipPrimitive.Root>
    </TooltipPrimitive.Provider>
  );
}
