"use client";

import * as PopoverPrimitive from "@radix-ui/react-popover";
import type { ComponentProps } from "react";
import { cx } from "./class-names";

/** Radix popover (a non-modal dialog: Esc and outside click close it, focus returns to the trigger). */
export const Popover = PopoverPrimitive.Root;
export const PopoverTrigger = PopoverPrimitive.Trigger;
export const PopoverClose = PopoverPrimitive.Close;

export function PopoverContent({
  className,
  sideOffset = 8,
  align = "start",
  ...props
}: ComponentProps<typeof PopoverPrimitive.Content>) {
  return (
    <PopoverPrimitive.Portal>
      <PopoverPrimitive.Content
        sideOffset={sideOffset}
        align={align}
        collisionPadding={8}
        className={cx(
          // Never taller than the room the side it opens on has, so it cannot push the page into scrolling.
          "z-(--z-popover) max-h-(--radix-popover-content-available-height) animate-enter overflow-y-auto rounded-lg bg-surface p-3 shadow-3 outline-none",
          className,
        )}
        {...props}
      />
    </PopoverPrimitive.Portal>
  );
}
