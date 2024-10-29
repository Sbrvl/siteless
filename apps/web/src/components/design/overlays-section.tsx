"use client";

import { Check, Download, History, Layers, ListPlus, MoreHorizontal, Share2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { Drawer } from "@/components/ui/drawer";
import { IconButton } from "@/components/ui/icon-button";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { StatusTag } from "@/components/ui/status-tag";
import { Toast } from "@/components/ui/toast";
import { Tooltip } from "@/components/ui/tooltip";
import { showToast } from "@/lib/toast";
import { GallerySection, Specimen } from "./specimen";

const RUNS = [
  { trade: "Plumbers", area: "Montreal and 7 towns", when: "Today", leads: 34 },
  { trade: "Hair salons", area: "Laval", when: "Yesterday", leads: 21 },
  { trade: "Roofers", area: "Longueuil", when: "Dec 12", leads: 9 },
];

function RunsDrawer() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button icon={History} onClick={() => setOpen(true)}>
        Runs history
      </Button>
      <Drawer open={open} onOpenChange={setOpen} title="Runs" description="Every search, newest first">
        <ul className="divide-y divide-border">
          {RUNS.map((run) => (
            <li key={run.trade} className="flex items-center gap-3 px-6 py-3.5">
              <div className="min-w-0 flex-1">
                <p className="text-base font-semibold text-fg">
                  {run.trade} in {run.area}
                </p>
                <p className="text-sm text-fg-3">
                  {run.when} · {run.leads} leads
                </p>
              </div>
              <Button size="sm" variant="quiet">
                Run again
              </Button>
            </li>
          ))}
        </ul>
      </Drawer>
    </>
  );
}

export function OverlaysSection() {
  const [followUp, setFollowUp] = useState<string | null>("2026-12-22");
  return (
    <GallerySection
      id="overlays"
      title="Overlays"
      description="Menus, popovers, tooltips, drawers and toasts float on the level-3 shadow. Each closes with Esc and gives focus back to what opened it."
    >
      <div className="grid gap-6 md:grid-cols-2">
        <Specimen label="Menu" note="Radix: typeahead, arrows, focus return">
          <Menu>
            <MenuTrigger asChild>
              <IconButton label="More actions" icon={MoreHorizontal} />
            </MenuTrigger>
            <MenuContent align="start">
              <MenuItem icon={ListPlus} shortcut="s">
                Save to list
              </MenuItem>
              <MenuItem icon={Download} shortcut="e">
                Export
              </MenuItem>
              <MenuItem icon={Share2}>Copy link</MenuItem>
              <MenuSeparator />
              <MenuItem disabled>Open in Maps (no profile)</MenuItem>
            </MenuContent>
          </Menu>
          <Tooltip content="Tooltips name a control" shortcut="?">
            <Button variant="quiet">Hover or focus me</Button>
          </Tooltip>
        </Specimen>
        <Specimen label="Popover" note="non-modal; the layers picker">
          <Popover>
            <PopoverTrigger asChild>
              <Button icon={Layers}>Layers</Button>
            </PopoverTrigger>
            <PopoverContent aria-label="Map layers" className="grid w-56 gap-1 p-2">
              {["Default", "Bright", "Dark", "Lead density"].map((layer, index) => (
                <button
                  key={layer}
                  type="button"
                  className="flex h-9 items-center gap-3 rounded-md px-3 text-left text-base text-fg hover:bg-surface-3"
                >
                  <Check
                    aria-hidden="true"
                    className={index === 0 ? "size-4 text-action" : "size-4 opacity-0"}
                  />
                  {layer}
                </button>
              ))}
            </PopoverContent>
          </Popover>
          <RunsDrawer />
        </Specimen>
        <Specimen label="DatePicker" note="quick picks and a keyboard calendar">
          <DatePicker label="Follow-up" value={followUp} onChange={setFollowUp} />
          <StatusTag stage="contacted" />
        </Specimen>
        <Specimen
          label="Toast"
          note="ink snackbar; Undo is the one blue-on-ink control"
          className="grid gap-3"
        >
          <Toast
            message="Moved Drain Express Verdun to Contacted"
            action={{ label: "Undo", onAction: () => {} }}
            onDismiss={() => {}}
          />
          <Button
            size="sm"
            className="justify-self-start"
            onClick={() =>
              showToast({
                message: "Saved to Laval plumbers to call",
                action: { label: "Undo", run: () => {} },
              })
            }
          >
            Show a live toast
          </Button>
        </Specimen>
      </div>
    </GallerySection>
  );
}
