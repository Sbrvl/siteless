"use client";

import { BookmarkPlus, ListPlus } from "lucide-react";
import { useId, useState, type FormEvent, type ReactElement } from "react";
import { Button } from "@/components/ui/button";
import { cx, focusRing } from "@/components/ui/class-names";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useListActions, useListMembership, useLists, type PlaceList } from "@/lib/api/lists";

type ListPickerProps = {
  /** The places to add, e.g. the open place or the selection. */
  placeIds: number[];
  /** The button that opens it; defaults to "Add to list". */
  children?: ReactElement;
  /** Called once the places are on a list. */
  onAdded?: (list: PlaceList) => void;
  align?: "start" | "center" | "end";
  side?: "top" | "bottom";
};

const inputClass = cx(
  "h-9 min-w-0 flex-1 rounded-md border border-border-strong bg-surface px-3 text-base text-fg placeholder:text-fg-3",
  focusRing,
  "focus-visible:outline-offset-0",
);

/**
 * Adds places to a saved list, or to a new one named on the spot. The toast that follows undoes it.
 * Used by the board's bulk bar; the place card's Save and the map's bulk bar can mount it too.
 */
export function ListPicker({
  placeIds,
  children,
  onAdded,
  align = "start",
  side = "bottom",
}: ListPickerProps) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const lists = useLists();
  const { create } = useListActions();
  const { add } = useListMembership();
  const count = placeIds.length;
  const inputId = useId();
  const errorId = useId();

  const addTo = async (list: PlaceList) => {
    setBusy(true);
    const added = await add(list, placeIds);
    setBusy(false);
    if (!added) return;
    setOpen(false);
    onAdded?.(list);
  };

  const onCreate = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const list = await create(name.trim());
      setName("");
      await addTo(list);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Popover
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        setError(null);
      }}
    >
      <PopoverTrigger asChild>
        {children ?? (
          <Button size="sm" icon={BookmarkPlus} disabled={count === 0}>
            Add to list
          </Button>
        )}
      </PopoverTrigger>
      <PopoverContent align={align} side={side} aria-label="Add to a list" className="w-72 p-0">
        <p className="border-b border-border px-4 py-2.5 text-sm font-semibold text-fg">
          Add {count === 1 ? "1 place" : `${count} places`} to a list
        </p>
        <ul className="max-h-60 overflow-y-auto py-1" aria-busy={lists.isPending || busy}>
          {lists.isPending && <li className="px-4 py-2 text-sm text-fg-3">Loading lists…</li>}
          {lists.isError && (
            <li className="px-4 py-2 text-sm text-fg-2">Could not load the lists: {lists.error.message}</li>
          )}
          {lists.data?.length === 0 && (
            <li className="px-4 py-2 text-sm text-fg-3">No lists yet. Name one below.</li>
          )}
          {lists.data?.map((list) => (
            <li key={list.id}>
              <button
                type="button"
                disabled={busy}
                onClick={() => void addTo(list)}
                className={cx(
                  "flex h-9 w-full items-center gap-3 px-4 text-left text-base text-fg hover:bg-surface-3 disabled:text-fg-disabled",
                  focusRing,
                  "focus-visible:-outline-offset-2",
                )}
              >
                <span className="min-w-0 flex-1 truncate">{list.name}</span>
                <span className="text-xs text-fg-3 tabular-nums">{list.place_count}</span>
              </button>
            </li>
          ))}
        </ul>
        <form onSubmit={onCreate} className="grid gap-2 border-t border-border p-3">
          <label htmlFor={inputId} className="text-xs font-medium text-fg-3">
            New list
          </label>
          <div className="flex gap-2">
            <input
              id={inputId}
              value={name}
              maxLength={80}
              placeholder="e.g. Laval plumbers to call"
              onChange={(event) => setName(event.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? errorId : undefined}
              className={inputClass}
            />
            <Button
              type="submit"
              size="sm"
              variant="primary"
              icon={ListPlus}
              disabled={!name.trim()}
              loading={busy}
            >
              Create
            </Button>
          </div>
          {error && (
            <p id={errorId} className="text-sm text-fg-2">
              {error}
            </p>
          )}
        </form>
      </PopoverContent>
    </Popover>
  );
}
