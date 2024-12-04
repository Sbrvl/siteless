"use client";

import { ListPicker } from "@/components/lists/list-picker";
import { Bookmark, ChevronDown, Download, ListChecks, X } from "lucide-react";
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { STAGES } from "@/components/ui/status-tag";
import type { PlaceStatus } from "@/lib/api/client";
import { EXPORT_LABELS, type ExportFormat } from "./export";

const ON_INK =
  "inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-sm font-medium text-action-on-ink hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-action-on-ink [&_svg]:size-4";

type BulkBarProps = {
  ids: number[];
  onStatus: (status: PlaceStatus) => void;
  exportHref: (format: ExportFormat) => string;
  onClear: () => void;
};

const LAW = "Check the anti-spam law where your leads are before any cold outreach.";

/** What to do with the selected places: set a stage, save them to a list, export them. */
export function BulkBar({ ids, onStatus, exportHref, onClear }: BulkBarProps) {
  const count = ids.length;
  if (count === 0) return null;
  return (
    <div
      role="toolbar"
      data-bulk
      aria-label="Selected places"
      className="absolute inset-x-3 bottom-3 z-10 flex animate-rise items-center gap-1 rounded-xl bg-ink py-1.5 pr-1.5 pl-4 text-sm text-on-ink shadow-3"
    >
      <span className="mr-auto font-medium whitespace-nowrap tabular-nums">{count} selected</span>
      <Menu>
        <MenuTrigger className={ON_INK}>
          <ListChecks aria-hidden="true" />
          <span className="max-[420px]:sr-only">Stage</span>
          <ChevronDown aria-hidden="true" />
        </MenuTrigger>
        <MenuContent align="end" side="top">
          {STAGES.map((stage, index) => (
            <MenuItem
              key={stage.value}
              icon={stage.icon}
              shortcut={String(index + 1)}
              onSelect={() => onStatus(stage.value)}
            >
              {stage.label}
            </MenuItem>
          ))}
        </MenuContent>
      </Menu>
      <ListPicker placeIds={ids} side="top" align="end">
        <button type="button" data-save className={ON_INK} aria-keyshortcuts="s">
          <Bookmark aria-hidden="true" />
          <span className="max-[420px]:sr-only">Save</span>
        </button>
      </ListPicker>
      <Menu>
        <MenuTrigger className={ON_INK} aria-keyshortcuts="e">
          <Download aria-hidden="true" />
          <span className="max-[420px]:sr-only">Export</span>
        </MenuTrigger>
        <MenuContent align="end" side="top" className="max-w-64">
          {(Object.keys(EXPORT_LABELS) as ExportFormat[]).map((format) => (
            // The API answers with an attachment, so the page stays where it is.
            <MenuItem key={format} onSelect={() => window.location.assign(exportHref(format))}>
              {EXPORT_LABELS[format]}
            </MenuItem>
          ))}
          <MenuSeparator />
          <MenuLabel>{LAW}</MenuLabel>
        </MenuContent>
      </Menu>
      <button type="button" aria-label="Clear the selection" className={ON_INK} onClick={onClear}>
        <X aria-hidden="true" />
      </button>
    </div>
  );
}
