"use client";

import { Bookmark, Plus } from "lucide-react";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { cx, focusRing } from "@/components/ui/class-names";
import { ErrorState } from "@/components/ui/error-state";
import { Modal } from "@/components/ui/modal";
import { Skeleton } from "@/components/ui/skeleton";
import { useAddToList, useLists } from "@/lib/api/queries";
import { formatCount } from "@/lib/format";
import { showToast } from "@/lib/toast";

type SaveDialogProps = {
  /** The places to save, and how to name them: the place's name, or "3 places". */
  target: { ids: number[]; name: string } | null;
  onClose: () => void;
};

/**
 * Save places to a list, or to a new one. A small inline picker: PR F's ListPicker replaces it once
 * both land.
 */
export function SaveDialog({ target, onClose }: SaveDialogProps) {
  const lists = useLists();
  const add = useAddToList();
  const [name, setName] = useState("");

  const save = (list: number | { name: string }, listName: string) => {
    if (!target) return;
    add.mutate(
      { ids: target.ids, list },
      {
        onSuccess: () => {
          showToast({ message: `${target.name} saved to ${listName}` });
          setName("");
          onClose();
        },
      },
    );
  };
  const create = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (trimmed) save({ name: trimmed }, trimmed);
  };

  return (
    <Modal
      open={target !== null}
      onOpenChange={(open) => !open && onClose()}
      title={`Save ${target?.name ?? ""} to a list`}
      className="max-w-[420px]"
    >
      <div className="max-h-[48vh] overflow-y-auto py-2">
        {lists.isPending && (
          <div className="grid gap-3 px-4 py-2" role="status" aria-label="Loading lists">
            <Skeleton className="h-4 w-1/2" />
            <Skeleton className="h-4 w-2/5" />
          </div>
        )}
        {lists.isError && (
          <div className="px-4 py-2">
            <ErrorState
              title="Could not load your lists"
              fix={lists.error.message}
              onRetry={() => lists.refetch()}
            />
          </div>
        )}
        {lists.data?.length === 0 && (
          <p className="px-4 py-2 text-base text-fg-2">No lists yet. Name the first one below.</p>
        )}
        <ul aria-label="Lists">
          {lists.data?.map((list) => (
            <li key={list.id}>
              <button
                type="button"
                disabled={add.isPending}
                onClick={() => save(list.id, list.name)}
                className={cx(
                  "flex h-11 w-full items-center gap-3 px-4 text-left text-base text-fg hover:bg-surface-2",
                  focusRing,
                )}
              >
                <Bookmark aria-hidden="true" className="size-[18px] text-fg-2" />
                <span className="min-w-0 flex-1 truncate">{list.name}</span>
                <span className="text-sm text-fg-3">{formatCount(list.place_count, "place")}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
      <form onSubmit={create} className="flex items-center gap-2 border-t border-border px-4 py-3">
        <input
          aria-label="New list name"
          placeholder="New list, e.g. Laval plumbers to call"
          value={name}
          maxLength={80}
          onChange={(event) => setName(event.target.value)}
          className="h-9 min-w-0 flex-1 rounded-full border border-border-strong bg-surface px-4 text-base text-fg outline-none placeholder:text-fg-3 focus:border-action focus:ring-3 focus:ring-action-soft"
        />
        <Button type="submit" icon={Plus} loading={add.isPending} disabled={!name.trim()}>
          Create
        </Button>
      </form>
      {add.isError && (
        <p role="alert" className="px-4 pb-3 text-sm text-fg-2">
          {add.error.message}
        </p>
      )}
    </Modal>
  );
}
