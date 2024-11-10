"use client";

import * as TabsPrimitive from "@radix-ui/react-tabs";
import type { ComponentProps } from "react";
import { cx, focusRing } from "./class-names";

/** Radix tabs (arrow keys, automatic activation) drawn as the place card's underlined tabs. */
export const Tabs = TabsPrimitive.Root;

export function TabList({ className, ...props }: ComponentProps<typeof TabsPrimitive.List>) {
  return <TabsPrimitive.List className={cx("flex border-b border-border px-3", className)} {...props} />;
}

export function Tab({ className, ...props }: ComponentProps<typeof TabsPrimitive.Trigger>) {
  return (
    <TabsPrimitive.Trigger
      className={cx(
        "-mb-px flex-1 border-b-[3px] border-transparent px-2 pt-3 pb-2.5 text-sm font-semibold text-fg-3",
        "transition-colors duration-(--duration-fast) ease-out hover:text-fg",
        "data-[state=active]:border-action data-[state=active]:text-action",
        focusRing,
        "focus-visible:-outline-offset-2",
        className,
      )}
      {...props}
    />
  );
}

export function TabPanel({ className, ...props }: ComponentProps<typeof TabsPrimitive.Content>) {
  return (
    <TabsPrimitive.Content
      className={cx(focusRing, "focus-visible:-outline-offset-2", className)}
      {...props}
    />
  );
}
