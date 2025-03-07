"use client";

import { PhoneCall } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { SkeletonList } from "@/components/ui/skeleton";
import { useActivity, useLogCall, type CallOutcome } from "@/lib/api/queries";
import { STATUS_WORDS } from "@/lib/api/status";
import type { components } from "@/lib/api/schema";
import { formatWhen } from "@/lib/format";

type Entry = components["schemas"]["ActivityPage"]["items"][number];

const OUTCOMES: { value: CallOutcome; label: string }[] = [
  { value: "talked", label: "Talked" },
  { value: "voicemail", label: "Voicemail" },
  { value: "no_answer", label: "No answer" },
];
const OUTCOME_WORDS = Object.fromEntries(OUTCOMES.map(({ value, label }) => [value, label]));

/** One line of history in plain words. */
export function describeEntry(entry: Entry): string {
  switch (entry.kind) {
    case "status":
      return `Stage ${STATUS_WORDS[entry.detail.previous]} → ${STATUS_WORDS[entry.detail.status]}`;
    case "note":
      return entry.detail.note ? `Note: ${entry.detail.note}` : "Note cleared";
    case "follow_up":
      return entry.detail.follow_up_at
        ? `Follow-up set for ${entry.detail.follow_up_at}`
        : "Follow-up cleared";
    case "list":
      return `${entry.detail.action === "added" ? "Saved to" : "Removed from"} ${entry.detail.list_name}`;
    case "call":
      return `Call: ${OUTCOME_WORDS[entry.detail.outcome]}${entry.detail.note ? `, ${entry.detail.note}` : ""}`;
    case "pitch":
      return `Drafted ${entry.detail.channel === "email" ? "an email" : "a call script"} (${entry.detail.language})`;
  }
}

function LogCall({ placeId }: { placeId: number }) {
  const log = useLogCall(placeId);
  const [note, setNote] = useState("");
  return (
    <form
      className="grid gap-2 border-b border-border px-6 py-4"
      aria-label="Log a call"
      onSubmit={(event) => event.preventDefault()}
    >
      <h3 className="text-lg font-semibold text-fg">Log a call</h3>
      <input
        aria-label="Call note"
        placeholder="Optional note"
        value={note}
        onChange={(event) => setNote(event.target.value)}
        className="h-9 rounded-full border border-border-strong bg-surface px-4 text-base text-fg outline-none placeholder:text-fg-3 focus:border-action focus:ring-3 focus:ring-action-soft"
      />
      <div className="flex flex-wrap gap-2">
        {OUTCOMES.map(({ value, label }) => (
          <Button
            key={value}
            size="sm"
            icon={value === "talked" ? PhoneCall : undefined}
            disabled={log.isPending}
            onClick={() =>
              log.mutate({ outcome: value, note: note.trim() }, { onSuccess: () => setNote("") })
            }
          >
            {label}
          </Button>
        ))}
      </div>
      {log.isError && (
        <p role="alert" className="text-sm text-fg-2">
          Could not log the call: {log.error.message}
        </p>
      )}
    </form>
  );
}

/** The place's history, newest first, and a way to log a call. */
export function ActivityTab({ placeId }: { placeId: number }) {
  const activity = useActivity(placeId);
  const entries = activity.data?.pages.flatMap((page) => page.items) ?? [];
  return (
    <>
      <LogCall placeId={placeId} />
      {activity.isPending && <SkeletonList count={2} label="Loading the activity" />}
      {activity.isError && (
        <div className="p-4">
          <ErrorState
            title="Could not load the activity"
            fix={activity.error.message}
            onRetry={() => activity.refetch()}
          />
        </div>
      )}
      {activity.isSuccess && entries.length === 0 && (
        <EmptyState
          title="Nothing yet"
          description="Stage changes, notes, follow-ups, lists and calls show here."
        />
      )}
      {entries.length > 0 && (
        <ol aria-label="Activity" className="px-6 py-3">
          {entries.map((entry) => (
            <li key={entry.id} className="flex gap-3 py-2 text-base">
              <span aria-hidden="true" className="mt-2 size-2 shrink-0 rounded-full bg-border-strong" />
              <span className="min-w-0 flex-1">
                <span className="block text-fg">{describeEntry(entry)}</span>
                <time dateTime={entry.created_at} className="text-sm text-fg-3">
                  {formatWhen(entry.created_at)}
                </time>
              </span>
            </li>
          ))}
        </ol>
      )}
      {activity.hasNextPage && (
        <div className="px-6 pb-4">
          <Button size="sm" loading={activity.isFetchingNextPage} onClick={() => activity.fetchNextPage()}>
            Older activity
          </Button>
        </div>
      )}
    </>
  );
}
