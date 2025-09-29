"use client";

import { ChevronDown, Download, ListChecks, LoaderCircle, UserPlus, X } from "lucide-react";
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { STAGES } from "@/components/ui/status-tag";
import type { PlaceStatus } from "@/lib/api/client";
import { EXPORT_LABELS, type ExportFormat } from "./export";

const ON_INK =
  "inline-flex h-8 items-center gap-1.5 rounded-full px-2.5 text-sm font-medium text-action-on-ink hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-action-on-ink [&_svg]:size-4";

type BulkBarProps = {
  ids: number[];
  onStatus: (status: PlaceStatus) => void;
  onAddToCrm: () => void;
  onExport: (format: ExportFormat) => void;
  /** An export is being prepared: the Export menu is busy and takes no second click. */
  exporting?: boolean;
  onClear: () => void;
};

const LAW = "Check the anti-spam law where your leads are before any cold outreach.";

/** What to do with the selected places: add them to the CRM, set a stage, export them. */
export function BulkBar({ ids, onStatus, onAddToCrm, onExport, exporting = false, onClear }: BulkBarProps) {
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
      <button type="button" data-save className={ON_INK} aria-keyshortcuts="s" onClick={onAddToCrm}>
        <UserPlus aria-hidden="true" />
        <span className="max-[420px]:sr-only">Add to CRM</span>
      </button>
      <Menu>
        <MenuTrigger
          className={`${ON_INK} disabled:opacity-60 aria-busy:cursor-wait`}
          aria-keyshortcuts="e"
          disabled={exporting}
          aria-busy={exporting || undefined}
        >
          {exporting ? (
            <LoaderCircle aria-hidden="true" className="animate-spin" />
          ) : (
            <Download aria-hidden="true" />
          )}
          <span className="max-[420px]:sr-only">{exporting ? "Exporting…" : "Export"}</span>
        </MenuTrigger>
        <MenuContent align="end" side="top" className="max-w-64">
          {(Object.keys(EXPORT_LABELS) as ExportFormat[]).map((format) => (
            <MenuItem key={format} onSelect={() => onExport(format)}>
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
