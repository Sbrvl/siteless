"use client";

import { Bookmark, Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { formatDay, todayIso } from "@/components/ui/calendar";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { SkeletonList } from "@/components/ui/skeleton";
import { useListActions, useLists, type PlaceList } from "@/lib/api/lists";
import { listHref } from "@/lib/routes";
import { ListActionsMenu } from "./list-actions-menu";
import { ListNameDialog } from "./list-dialogs";

const places = (count: number) => `${count} ${count === 1 ? "place" : "places"}`;

function ListRow({ list }: { list: PlaceList }) {
  return (
    <li className="group relative flex items-center gap-4 border-b border-border px-4 py-3 last:border-b-0 hover:bg-surface-2 has-[a:focus-visible]:outline-2 has-[a:focus-visible]:-outline-offset-2 has-[a:focus-visible]:outline-focus md:px-5">
      <span
        aria-hidden="true"
        className="grid size-10 shrink-0 place-items-center rounded-full bg-surface-3 text-fg-2"
      >
        <Bookmark className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <Link
          href={listHref(list.id)}
          className="block truncate text-base font-semibold text-fg no-underline outline-none after:absolute after:inset-0"
        >
          {list.name}
        </Link>
        <p className="text-sm text-fg-3 tabular-nums">
          {places(list.place_count)} · updated {formatDay(todayIso(new Date(list.updated_at)))}
        </p>
      </div>
      <div className="relative z-10">
        <ListActionsMenu list={list} />
      </div>
    </li>
  );
}

/** Every saved list: open one, rename, export or delete it, or start a new one. */
export function ListsView() {
  const lists = useLists();
  const { create } = useListActions();
  const router = useRouter();
  const [creating, setCreating] = useState(false);

  const body = () => {
    if (lists.isPending) return <SkeletonList count={4} label="Loading lists" />;
    if (lists.isError)
      return (
        <div className="p-4">
          <ErrorState
            title="Could not load the lists"
            fix={lists.error.message}
            onRetry={() => void lists.refetch()}
            retrying={lists.isFetching}
          />
        </div>
      );
    if (lists.data.length === 0)
      return (
        <EmptyState
          icon={Bookmark}
          title="No lists yet"
          description="Group the places you want to work together, like “Laval plumbers to call”. Add places from the leads table or a lead’s page."
        >
          <Button size="sm" icon={Plus} onClick={() => setCreating(true)}>
            New list
          </Button>
        </EmptyState>
      );
    return (
      <ul aria-label="Lists">
        {lists.data.map((list) => (
          <ListRow key={list.id} list={list} />
        ))}
      </ul>
    );
  };

  return (
    <div className="h-full overflow-y-auto bg-surface-2">
      <div className="mx-auto w-full max-w-3xl px-0 py-0 md:px-5 md:py-6">
        <div className="flex items-center gap-3 px-4 py-3 md:px-0 md:pt-0 md:pb-4">
          <h1 className="text-xl font-semibold text-fg">Lists</h1>
          {lists.data && <span className="text-sm text-fg-3 tabular-nums">{lists.data.length}</span>}
          <Button
            size="sm"
            variant="primary"
            icon={Plus}
            className="ml-auto"
            onClick={() => setCreating(true)}
          >
            New list
          </Button>
        </div>
        <div className="overflow-hidden border-y border-border bg-surface md:rounded-lg md:border">
          {body()}
        </div>
      </div>
      <ListNameDialog
        open={creating}
        onOpenChange={setCreating}
        title="New list"
        submitLabel="Create list"
        onSubmit={async (name) => {
          const list = await create(name);
          router.push(listHref(list.id));
        }}
      />
    </div>
  );
}
