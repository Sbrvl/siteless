"use client";

import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { cx, focusRing } from "@/components/ui/class-names";
import { Sheet } from "@/components/ui/sheet";
import type { Snap } from "@/components/ui/sheet-snap";

type SidePanelProps = {
  mobile: boolean;
  label: string;
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
  snap: Snap;
  onSnapChange: (snap: Snap) => void;
  children: ReactNode;
};

/**
 * The results panel: 408 px on the left under the search card, collapsible to a tab; on a phone,
 * a bottom sheet with three heights.
 */
export function SidePanel({
  mobile,
  label,
  collapsed,
  onCollapsedChange,
  snap,
  onSnapChange,
  children,
}: SidePanelProps) {
  if (mobile) {
    return (
      <Sheet label={label} snap={snap} onSnapChange={onSnapChange}>
        <div className="relative flex h-full flex-col">{children}</div>
      </Sheet>
    );
  }
  return (
    <aside
      aria-label={label}
      className={cx(
        "absolute inset-y-0 left-0 z-(--z-panel) flex w-(--panel-width) flex-col bg-surface shadow-panel",
        "transition-transform duration-(--duration-slow) ease-(--ease-standard)",
        collapsed && "-translate-x-full",
      )}
    >
      <div className="flex min-h-0 flex-1 flex-col pt-[72px]" inert={collapsed}>
        <div className="relative flex min-h-0 flex-1 flex-col">{children}</div>
      </div>
      <button
        type="button"
        onClick={() => onCollapsedChange(!collapsed)}
        aria-label={collapsed ? "Show the side panel" : "Hide the side panel"}
        aria-expanded={!collapsed}
        className={cx(
          "absolute top-1/2 -right-[23px] grid h-12 w-[23px] -translate-y-1/2 place-items-center rounded-r-lg bg-surface text-fg-2 shadow-[2px_0_4px_rgb(0_0_0/0.15)] hover:text-fg",
          focusRing,
        )}
      >
        {collapsed ? (
          <ChevronRight aria-hidden="true" className="size-4" />
        ) : (
          <ChevronLeft aria-hidden="true" className="size-4" />
        )}
      </button>
    </aside>
  );
}
