"use client";

import { ArrowRightLeft, BookmarkPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { Menu, MenuContent, MenuItem, MenuLabel, MenuTrigger } from "@/components/ui/menu";
import { STAGES } from "@/components/ui/status-tag";
import { ListPicker } from "@/components/lists/list-picker";
import type { Stage } from "@/lib/api/board";

type BulkBarProps = {
  ids: number[];
  onMove: (stage: Stage) => void;
  onClear: () => void;
};

/** The selection's actions, floating at the bottom: move all to a stage, add all to a list. */
export function BulkBar({ ids, onMove, onClear }: BulkBarProps) {
  return (
    <div
      role="region"
      aria-label="Selected places"
      className="fixed bottom-6 left-1/2 z-(--z-panel) flex -translate-x-1/2 animate-rise items-center gap-2 rounded-full bg-surface py-1.5 pr-1.5 pl-4 shadow-3"
    >
      <span className="text-sm font-semibold whitespace-nowrap text-fg tabular-nums">
        {ids.length} selected
      </span>
      <Menu>
        <MenuTrigger asChild>
          <Button size="sm" icon={ArrowRightLeft}>
            Move to
          </Button>
        </MenuTrigger>
        <MenuContent side="top" align="center">
          <MenuLabel>Move {ids.length} to</MenuLabel>
          {STAGES.map(({ value, label, icon }) => (
            <MenuItem key={value} icon={icon} onSelect={() => onMove(value)}>
              {label}
            </MenuItem>
          ))}
        </MenuContent>
      </Menu>
      <ListPicker placeIds={ids} side="top" align="center" onAdded={onClear}>
        <Button size="sm" icon={BookmarkPlus}>
          <span className="hidden sm:inline">Add to list</span>
          <span className="sm:hidden">List</span>
        </Button>
      </ListPicker>
      <IconButton size="sm" icon={X} label="Clear the selection" shortcut="Esc" onClick={onClear} />
    </div>
  );
}
