"use client";

import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import { cloneElement, type ReactElement, type ReactNode } from "react";
import { Kbd } from "./kbd";

type TooltipProps = {
  content: ReactNode;
  /** A key that does the same thing, shown after the text, e.g. "/". */
  shortcut?: string;
  side?: "top" | "right" | "bottom" | "left";
  /** The tooltip repeats the control's accessible name, so it must not also describe it. */
  repeatsName?: boolean;
  children: ReactElement;
};

type Props = Record<string, unknown>;
type TriggerProps = Props & { children: ReactElement<Props> };

const isHandler = (key: string, value: unknown): value is (...args: unknown[]) => void =>
  /^on[A-Z]/.test(key) && typeof value === "function";

function assignRef(ref: unknown, node: unknown) {
  if (typeof ref === "function") ref(node);
  else if (ref && typeof ref === "object" && "current" in ref) (ref as { current: unknown }).current = node;
}

/**
 * Hands Radix's trigger props to the control without aria-describedby, so a tooltip that repeats
 * the control's name is not read a second time. The control's own handlers run before Radix's,
 * and its own ref (a menu or dialog trigger's) is kept beside Radix's.
 */
function Undescribed({ children, ...trigger }: TriggerProps) {
  const own = children.props;
  const merged: Props = {};
  for (const [key, value] of Object.entries(trigger)) {
    if (key === "aria-describedby") continue;
    const mine = own[key];
    if (key === "ref") {
      merged.ref = (node: unknown) => {
        assignRef(mine, node);
        assignRef(value, node);
      };
      continue;
    }
    merged[key] =
      isHandler(key, value) && isHandler(key, mine)
        ? (...args: unknown[]) => {
            mine(...args);
            value(...args);
          }
        : value;
  }
  return cloneElement(children, merged);
}

/** Mounted once at the app root, so moving between neighbouring controls skips the open delay. */
export function TooltipProvider({ children }: { children: ReactNode }) {
  return (
    <TooltipPrimitive.Provider delayDuration={400} skipDelayDuration={200}>
      {children}
    </TooltipPrimitive.Provider>
  );
}

/**
 * A short ink label on hover and keyboard focus. It names a control and never holds the only copy
 * of information. Needs a TooltipProvider above it.
 */
export function Tooltip({ content, shortcut, side = "bottom", repeatsName = false, children }: TooltipProps) {
  return (
    <TooltipPrimitive.Root>
      <TooltipPrimitive.Trigger asChild>
        {repeatsName ? <Undescribed>{children as ReactElement<Props>}</Undescribed> : children}
      </TooltipPrimitive.Trigger>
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
  );
}
