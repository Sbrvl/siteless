"use client";

import { Command } from "cmdk";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { Kbd } from "@/components/ui/kbd";
import { Modal } from "@/components/ui/modal";
import { useRuns } from "@/lib/api/queries";
import { runLabel } from "@/lib/format";
import { parseSearch } from "@/lib/parse-search";
import { CRM } from "@/lib/routes";
import { shapeOf } from "@/lib/run-shapes";
import { planHref, runHref } from "@/lib/shell-url";

type CommandPaletteProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNewSearch: () => void;
  onShowShortcuts: () => void;
  onToggleTheme: () => void;
};

const GO_TO = [
  { label: "Find: the map", href: "/", keys: ["g", "m"] },
  { label: "CRM: leads", href: CRM.leads, keys: ["g", "c"] },
  { label: "CRM: pipeline", href: CRM.pipeline, keys: ["g", "p"] },
  { label: "CRM: lists", href: CRM.lists, keys: ["g", "l"] },
  { label: "CRM: follow-ups", href: CRM.followUps, keys: ["g", "f"] },
  { label: "Settings", href: "/settings", keys: undefined },
];

const ITEM =
  "flex h-8 cursor-pointer items-center justify-between gap-3 rounded-2 px-2 data-[selected=true]:bg-hover";
const GROUP =
  "[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-2 [&_[cmdk-group-heading]]:text-fg-3";

function PaletteItem({
  onSelect,
  keys,
  value,
  children,
}: {
  onSelect: () => void;
  keys?: string[];
  value?: string;
  children: ReactNode;
}) {
  return (
    <Command.Item onSelect={onSelect} value={value} className={ITEM}>
      <span className="truncate">{children}</span>
      {keys && (
        <span className="flex gap-1">
          {keys.map((key) => (
            <Kbd key={key}>{key}</Kbd>
          ))}
        </span>
      )}
    </Command.Item>
  );
}

export function CommandPalette({
  open,
  onOpenChange,
  onNewSearch,
  onShowShortcuts,
  onToggleTheme,
}: CommandPaletteProps) {
  const router = useRouter();
  const runs = useRuns().data ?? [];
  const [query, setQuery] = useState("");
  const pending = useRef<(() => void) | null>(null);
  const typedSearch = parseSearch(query);

  // Close first and act once focus is back on the page, so the action can move focus itself.
  const run = (action: () => void) => {
    pending.current = action;
    onOpenChange(false);
    setQuery("");
  };
  const runPending = () => {
    pending.current?.();
    pending.current = null;
  };

  return (
    <Modal open={open} onOpenChange={onOpenChange} title="Command palette" hideTitle onClosed={runPending}>
      <Command label="Command palette" loop>
        <Command.Input
          value={query}
          onValueChange={setQuery}
          placeholder="Type a command, a run, or a search like “plumbers in Lisbon”"
          className="h-11 w-full border-b border-line bg-transparent px-3 outline-none placeholder:text-fg-3"
        />
        <Command.List className="max-h-[52vh] overflow-y-auto p-1">
          {!typedSearch.where && (
            <Command.Empty className="px-2 py-6 text-center text-fg-2">No matching command.</Command.Empty>
          )}
          {typedSearch.where && (
            <Command.Group heading="Search" forceMount className={GROUP}>
              <Command.Item
                forceMount
                value={`search ${query}`}
                onSelect={() => run(() => router.push(planHref(typedSearch.niche, typedSearch.where)))}
                className={ITEM}
              >
                Plan {typedSearch.niche} in {typedSearch.where}
                <Kbd>↵</Kbd>
              </Command.Item>
            </Command.Group>
          )}
          <Command.Group heading="Actions" className={GROUP}>
            <PaletteItem onSelect={() => run(onNewSearch)} keys={["/"]}>
              New search
            </PaletteItem>
            <PaletteItem onSelect={() => run(onShowShortcuts)} keys={["?"]}>
              Keyboard shortcuts
            </PaletteItem>
            <PaletteItem onSelect={() => run(onToggleTheme)} keys={["⌘", "⇧", "L"]}>
              Switch light and dark
            </PaletteItem>
          </Command.Group>
          <Command.Group heading="Go to" className={GROUP}>
            {GO_TO.map(({ label, href, keys }) => (
              <PaletteItem key={href} onSelect={() => run(() => router.push(href))} keys={keys}>
                {label}
              </PaletteItem>
            ))}
          </Command.Group>
          {runs.length > 0 && (
            <Command.Group heading="Recent runs" className={GROUP}>
              {runs.slice(0, 6).map((item) => (
                <PaletteItem
                  key={item.id}
                  value={`run ${item.id} ${runLabel(item)}`}
                  onSelect={() => run(() => router.push(runHref(item.id, shapeOf(item.id))))}
                >
                  {runLabel(item)}
                </PaletteItem>
              ))}
            </Command.Group>
          )}
        </Command.List>
      </Command>
    </Modal>
  );
}
