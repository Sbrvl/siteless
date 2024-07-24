"use client";

import { Command } from "cmdk";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { Kbd } from "@/components/ui/kbd";
import { Modal } from "@/components/ui/modal";
import { parseSearch } from "@/lib/parse-search";
import { DEFAULT_FILTERS, planHref } from "@/lib/search";

type CommandPaletteProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNewSearch: () => void;
  onShowShortcuts: () => void;
  onToggleTheme: () => void;
};

function PaletteItem({
  onSelect,
  keys,
  children,
}: {
  onSelect: () => void;
  keys?: string[];
  children: ReactNode;
}) {
  return (
    <Command.Item
      onSelect={onSelect}
      className="flex h-10 cursor-pointer items-center justify-between rounded-md px-3 data-[selected=true]:bg-surface-hover"
    >
      <span>{children}</span>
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

const GROUP_CLASS =
  "[&_[cmdk-group-heading]]:text-caption [&_[cmdk-group-heading]]:text-muted [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:font-medium";

export function CommandPalette({
  open,
  onOpenChange,
  onNewSearch,
  onShowShortcuts,
  onToggleTheme,
}: CommandPaletteProps) {
  const router = useRouter();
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
          placeholder="Type a command, or a search like “plumbers in Laval”"
          className="h-12 w-full border-b border-border bg-transparent px-4 text-base outline-none placeholder:text-subtle"
        />
        <Command.List className="max-h-[50vh] overflow-y-auto p-2">
          {!typedSearch.where && (
            <Command.Empty className="px-3 py-6 text-center text-muted">No matching command.</Command.Empty>
          )}
          {typedSearch.where && (
            <Command.Group heading="Search" forceMount className={GROUP_CLASS}>
              <Command.Item
                forceMount
                value={`search ${query}`}
                onSelect={() =>
                  run(() => router.push(planHref({ ...typedSearch, filters: DEFAULT_FILTERS })))
                }
                className="flex h-10 cursor-pointer items-center rounded-md px-3 data-[selected=true]:bg-surface-hover"
              >
                Search {typedSearch.niche} in {typedSearch.where}
              </Command.Item>
            </Command.Group>
          )}
          <Command.Group heading="Actions" className={GROUP_CLASS}>
            <PaletteItem onSelect={() => run(onNewSearch)} keys={["/"]}>
              New search
            </PaletteItem>
            <PaletteItem onSelect={() => run(onToggleTheme)} keys={["⌘", "⇧", "L"]}>
              Toggle theme
            </PaletteItem>
            <PaletteItem onSelect={() => run(onShowShortcuts)} keys={["?"]}>
              Keyboard shortcuts
            </PaletteItem>
          </Command.Group>
          <Command.Group heading="Go to" className={GROUP_CLASS}>
            <PaletteItem onSelect={() => run(() => router.push("/"))}>Search</PaletteItem>
            <PaletteItem onSelect={() => run(() => router.push("/runs"))}>Runs</PaletteItem>
            <PaletteItem onSelect={() => run(() => router.push("/styleguide"))}>Style guide</PaletteItem>
          </Command.Group>
        </Command.List>
      </Command>
    </Modal>
  );
}
