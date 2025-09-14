"use client";

import { ArrowLeft, BookmarkX, KanbanSquare } from "lucide-react";
import Link from "next/link";
import { useToday } from "@/components/followups/use-today";
import { download, ExportMenu } from "@/components/pipeline/export-menu";
import { Button } from "@/components/ui/button";
import { cx, focusRing } from "@/components/ui/class-names";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { SkeletonList } from "@/components/ui/skeleton";
import { ApiError } from "@/lib/api/client";
import { listExportHref, useList, useListMembership, useListPlaces, type PlaceList } from "@/lib/api/lists";
import { CRM } from "@/lib/routes";
import { ListActionsMenu } from "./list-actions-menu";
import { ListPlaceRow, ROW_GRID } from "./list-place-row";

const linkButton = cx(
  "inline-flex h-8 items-center gap-1.5 rounded-full border border-border-control bg-surface px-3 text-sm font-medium text-action no-underline hover:bg-action-soft [&_svg]:size-4",
  focusRing,
);

function Places({ list }: { list: PlaceList }) {
  const today = useToday();
  const places = useListPlaces(list.id);
  const { remove } = useListMembership();

  if (places.isPending || !today) return <SkeletonList count={5} label="Loading the list's places" />;
  if (places.isError)
    return (
      <div className="p-4">
        <ErrorState
          title="Could not load the places"
          fix={places.error.message}
          onRetry={() => void places.refetch()}
          retrying={places.isFetching}
        />
      </div>
    );
  const rows = places.data.pages.flatMap((page) => page.places);
  if (rows.length === 0)
    return (
      <EmptyState
        icon={KanbanSquare}
        title="Nothing on this list yet"
        description="Select cards on the board, or open a place, and add them to this list."
      >
        <Link href={CRM.pipeline} className={linkButton}>
          Open the pipeline
        </Link>
      </EmptyState>
    );
  return (
    <>
      <div
        aria-hidden="true"
        className={cx(
          "hidden border-b border-border bg-surface-2 px-5 py-2 text-xs font-medium text-fg-3",
          ROW_GRID,
        )}
      >
        <span>Place</span>
        <span>Website</span>
        <span>Stage</span>
        <span>Rating</span>
        <span>Follow-up</span>
        <span />
      </div>
      <ul aria-label={`Places on ${list.name}`}>
        {rows.map((place) => (
          <ListPlaceRow
            key={place.id}
            place={place}
            today={today}
            onRemove={() => void remove(list, [place.id])}
          />
        ))}
      </ul>
      {places.hasNextPage && (
        <div className="border-t border-border p-3 text-center">
          <Button
            size="sm"
            variant="quiet"
            loading={places.isFetchingNextPage}
            onClick={() => void places.fetchNextPage()}
          >
            Show more
          </Button>
        </div>
      )}
    </>
  );
}

/** One list: its places as rows you can walk with the keyboard, remove (with Undo) and export. */
export function ListDetail({ id }: { id: number }) {
  const list = useList(id);

  const header = list.data && (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 md:px-0 md:pt-0 md:pb-4">
      <h1 className="min-w-0 truncate text-xl font-semibold text-fg">{list.data.name}</h1>
      <span className="text-sm text-fg-3 tabular-nums">
        {list.data.place_count} {list.data.place_count === 1 ? "place" : "places"}
      </span>
      <div className="ml-auto flex items-center gap-1">
        <ExportMenu
          onExport={(format) => download(listExportHref(id, format))}
          disabled={list.data.place_count === 0}
        />
        <ListActionsMenu list={list.data} afterDelete={CRM.lists} withExport={false} />
      </div>
    </div>
  );

  const body = () => {
    if (list.isPending) return <SkeletonList count={5} label="Loading the list" />;
    if (list.isError)
      return list.error instanceof ApiError && list.error.status === 404 ? (
        <EmptyState
          icon={BookmarkX}
          title="This list is gone"
          description="It was deleted, or the link is wrong. Its places are still on the board."
        >
          <Link href={CRM.lists} className={linkButton}>
            All lists
          </Link>
        </EmptyState>
      ) : (
        <div className="p-4">
          <ErrorState
            title="Could not load the list"
            fix={list.error.message}
            onRetry={() => void list.refetch()}
            retrying={list.isFetching}
          />
        </div>
      );
    return <Places list={list.data} />;
  };

  return (
    <div className="h-full overflow-y-auto bg-surface-2">
      <div className="mx-auto w-full max-w-5xl md:px-5 md:py-6">
        <Link
          href={CRM.lists}
          className={cx(
            "mx-4 mt-3 mb-1 inline-flex items-center gap-1 rounded-sm text-sm text-action no-underline md:mx-0 md:mt-0 md:mb-3",
            focusRing,
          )}
        >
          <ArrowLeft aria-hidden="true" className="size-4" />
          Lists
        </Link>
        {header}
        <div className="overflow-hidden border-y border-border bg-surface md:rounded-lg md:border">
          {body()}
        </div>
      </div>
    </div>
  );
}
