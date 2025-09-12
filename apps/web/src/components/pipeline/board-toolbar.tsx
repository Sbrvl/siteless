"use client";

import { Bookmark, Search, SlidersHorizontal } from "lucide-react";
import { useEffect, useState } from "react";
import { cx, focusRing } from "@/components/ui/class-names";
import {
  Menu,
  MenuContent,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from "@/components/ui/menu";
import { Pill } from "@/components/ui/pill";
import type { BoardFilters, BoardPresence } from "@/lib/api/pipeline";
import { useLists } from "@/lib/api/lists";

export const PRESENCE_WORDS: Record<BoardPresence, string> = {
  lead: "No real website",
  none: "No website",
  social_only: "Social page only",
  any: "Any website",
};

type BoardToolbarProps = { filters: BoardFilters; onChange: (change: Partial<BoardFilters>) => void };

/** Typed text reaches the filters after a pause, so the board does not refetch on every key. */
function SearchBox({ value, onChange }: { value: string; onChange: (q: string) => void }) {
  const [text, setText] = useState(value);
  const [synced, setSynced] = useState(value);
  if (value !== synced) {
    setSynced(value);
    setText(value);
  }
  useEffect(() => {
    if (text === value) return;
    const timer = setTimeout(() => onChange(text), 250);
    return () => clearTimeout(timer);
  }, [text, value, onChange]);
  return (
    <label className="relative flex min-w-0 flex-1 items-center md:w-64 md:flex-none">
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 size-4 text-fg-3" />
      <span className="sr-only">Search the board</span>
      <input
        type="search"
        value={text}
        maxLength={100}
        placeholder="Search"
        onChange={(event) => setText(event.target.value)}
        className={cx(
          "h-(--pill-height) w-full rounded-full border border-border-strong bg-surface pr-3 pl-9 text-sm text-fg placeholder:text-fg-3",
          focusRing,
          "focus-visible:outline-offset-0",
        )}
      />
    </label>
  );
}

/** Search, presence and list: the same filters the map uses, without the viewport. */
export function BoardToolbar({ filters, onChange }: BoardToolbarProps) {
  const lists = useLists();
  const list = lists.data?.find((entry) => entry.id === filters.listId);
  return (
    <div className="flex items-center gap-2 overflow-x-auto px-4 py-2 md:overflow-visible md:px-0 md:py-0">
      <SearchBox value={filters.q} onChange={(q) => onChange({ q })} />
      <Menu>
        <MenuTrigger asChild>
          <Pill
            menu
            icon={SlidersHorizontal}
            className={cx(
              filters.presence !== "any" && "border-transparent bg-action-soft text-action-strong",
            )}
          >
            {PRESENCE_WORDS[filters.presence]}
          </Pill>
        </MenuTrigger>
        <MenuContent align="end">
          <MenuLabel>Show</MenuLabel>
          <MenuRadioGroup
            value={filters.presence}
            onValueChange={(value) => onChange({ presence: value as BoardPresence })}
          >
            {(Object.keys(PRESENCE_WORDS) as BoardPresence[]).map((value) => (
              <MenuRadioItem key={value} value={value}>
                {PRESENCE_WORDS[value]}
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
        </MenuContent>
      </Menu>
      <Menu>
        <MenuTrigger asChild>
          <Pill
            menu
            icon={Bookmark}
            className={cx(list && "border-transparent bg-action-soft text-action-strong")}
          >
            <span className="max-w-40 truncate">{list ? list.name : "All lists"}</span>
          </Pill>
        </MenuTrigger>
        <MenuContent align="end" className="max-w-72">
          <MenuLabel>List</MenuLabel>
          <MenuRadioGroup
            value={String(filters.listId ?? "")}
            onValueChange={(value) => onChange({ listId: value ? Number(value) : null })}
          >
            <MenuRadioItem value="">All lists</MenuRadioItem>
            {lists.data && lists.data.length > 0 && <MenuSeparator />}
            {lists.data?.map((entry) => (
              <MenuRadioItem key={entry.id} value={String(entry.id)}>
                <span className="truncate">{entry.name}</span>
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
          {lists.data?.length === 0 && <p className="px-4 py-1.5 text-sm text-fg-3">No lists yet.</p>}
        </MenuContent>
      </Menu>
    </div>
  );
}
