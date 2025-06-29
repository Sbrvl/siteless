"use client";

import { Bookmark, CircleDot, Search, Wrench, X, type LucideIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { categoryLabel } from "@/components/results/category";
import { Button } from "@/components/ui/button";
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
import { STAGES } from "@/components/ui/status-tag";
import type { PlaceList } from "@/lib/api/lists";
import type { LeadsQuery } from "./leads-query";

type Option = { value: string; label: string };

/** A filter as a pill that opens a radio menu; blue while it filters. */
function FilterMenu({
  icon,
  label,
  all,
  value,
  options,
  onChange,
}: {
  icon: LucideIcon;
  label: string;
  all: string;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
}) {
  const current = options.find((option) => option.value === value);
  return (
    <Menu>
      <MenuTrigger asChild>
        <Pill
          menu
          icon={icon}
          aria-label={`${label}: ${current?.label ?? all}`}
          className={cx(current && "border-transparent bg-action-soft text-action-strong")}
        >
          <span className="max-w-36 truncate">{current?.label ?? all}</span>
        </Pill>
      </MenuTrigger>
      <MenuContent align="start" className="max-h-80 max-w-72 overflow-y-auto">
        <MenuLabel>{label}</MenuLabel>
        <MenuRadioGroup value={value} onValueChange={onChange}>
          <MenuRadioItem value="">{all}</MenuRadioItem>
          {options.length > 0 && <MenuSeparator />}
          {options.map((option) => (
            <MenuRadioItem key={option.value} value={option.value}>
              <span className="truncate">{option.label}</span>
            </MenuRadioItem>
          ))}
        </MenuRadioGroup>
      </MenuContent>
    </Menu>
  );
}

/** Typed words reach the URL after a pause, so history is not one entry per key. */
function SearchBox({ value, onChange }: { value: string; onChange: (q: string) => void }) {
  const [text, setText] = useState(value);
  const [synced, setSynced] = useState(value);
  if (value !== synced) {
    setSynced(value);
    setText(value);
  }
  useEffect(() => {
    if (text === value) return;
    const timer = setTimeout(() => onChange(text), 200);
    return () => clearTimeout(timer);
  }, [text, value, onChange]);
  return (
    <label className="relative flex min-w-0 basis-full items-center sm:w-64 sm:basis-auto">
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 size-4 text-fg-3" />
      <span className="sr-only">Search the leads</span>
      <input
        type="search"
        data-search-input
        aria-keyshortcuts="/"
        value={text}
        maxLength={100}
        placeholder="Search name, phone, note"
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

type LeadsToolbarProps = {
  query: LeadsQuery;
  lists: PlaceList[];
  trades: string[];
  onChange: (change: Partial<LeadsQuery>) => void;
};

/** Search, then status, list and trade filters, and a way back to everything. */
export function LeadsToolbar({ query, lists, trades, onChange }: LeadsToolbarProps) {
  const filtered = Boolean(query.q.trim() || query.status || query.list || query.trade);
  return (
    <div className="flex flex-wrap items-center gap-2 border-b border-border bg-surface px-4 py-2 md:px-5">
      <SearchBox value={query.q} onChange={(q) => onChange({ q })} />
      <FilterMenu
        icon={CircleDot}
        label="Status"
        all="Any status"
        value={query.status ?? ""}
        options={STAGES.map(({ value, label }) => ({ value, label }))}
        onChange={(value) => onChange({ status: (value || null) as LeadsQuery["status"] })}
      />
      <FilterMenu
        icon={Bookmark}
        label="List"
        all="Any list"
        value={query.list ? String(query.list) : ""}
        options={lists.map((list) => ({ value: String(list.id), label: list.name }))}
        onChange={(value) => onChange({ list: value ? Number(value) : null })}
      />
      <FilterMenu
        icon={Wrench}
        label="Trade"
        all="Any trade"
        value={query.trade ?? ""}
        options={trades.map((trade) => ({ value: trade, label: categoryLabel(trade) }))}
        onChange={(value) => onChange({ trade: value || null })}
      />
      {filtered && (
        <Button
          size="sm"
          variant="quiet"
          icon={X}
          onClick={() => onChange({ q: "", status: null, list: null, trade: null })}
        >
          Clear
        </Button>
      )}
    </div>
  );
}
