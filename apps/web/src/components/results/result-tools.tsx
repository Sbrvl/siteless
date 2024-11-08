"use client";

import { ArrowDownUp, Filter, Phone, Sparkle, Star } from "lucide-react";
import { Menu, MenuContent, MenuRadioGroup, MenuRadioItem, MenuTrigger } from "@/components/ui/menu";
import { Pill } from "@/components/ui/pill";
import { SORT_LABELS } from "@/lib/results";
import type { Pills, Sort } from "@/lib/shell-url";

const PILLS = [
  { key: "leads", label: "Leads only", icon: Filter },
  { key: "rated", label: "4.0+", icon: Star },
  { key: "phone", label: "Has phone", icon: Phone },
  { key: "fresh", label: "Not contacted", icon: Sparkle },
] as const;

type ResultToolsProps = {
  pills: Pills;
  onPills: (pills: Pills) => void;
  sort: Sort;
  onSort: (sort: Sort) => void;
  /** Distance needs a centre: the run's. */
  canSortByDistance: boolean;
  shown: number;
  total: number;
};

/** The filter pills and the sort menu over the results, with how many show. */
export function ResultTools({
  pills,
  onPills,
  sort,
  onSort,
  canSortByDistance,
  shown,
  total,
}: ResultToolsProps) {
  const sorts = (Object.keys(SORT_LABELS) as Sort[]).filter((key) => key !== "distance" || canSortByDistance);
  return (
    <div className="shrink-0 border-b border-border">
      <div
        role="group"
        aria-label="Filters"
        className="flex [scrollbar-width:none] gap-2 overflow-x-auto [mask-image:linear-gradient(to_right,black_calc(100%-32px),transparent)] px-4 pt-2.5 pb-2"
      >
        {PILLS.map(({ key, label, icon }) => (
          <Pill
            key={key}
            icon={icon}
            pressed={pills[key]}
            onPressedChange={(on) => onPills({ ...pills, [key]: on })}
          >
            {label}
          </Pill>
        ))}
      </div>
      <div className="flex items-center justify-between gap-2 px-5 pb-2 text-sm text-fg-3">
        <span aria-live="polite">{shown === total ? `${total} places` : `${shown} of ${total} places`}</span>
        <Menu>
          <MenuTrigger asChild>
            <button
              type="button"
              className="inline-flex items-center gap-1 rounded-full px-2 py-1 font-medium text-fg-2 hover:bg-surface-3 hover:text-fg"
            >
              <ArrowDownUp aria-hidden="true" className="size-4" />
              <span className="sr-only">Sort: </span>
              {SORT_LABELS[sort]}
            </button>
          </MenuTrigger>
          <MenuContent align="end">
            <MenuRadioGroup value={sort} onValueChange={(value) => onSort(value as Sort)}>
              {sorts.map((key) => (
                <MenuRadioItem key={key} value={key}>
                  {SORT_LABELS[key]}
                </MenuRadioItem>
              ))}
            </MenuRadioGroup>
          </MenuContent>
        </Menu>
      </div>
    </div>
  );
}
