"use client";

import { Check, CalendarCheck } from "lucide-react";
import Link from "next/link";
import { useRef } from "react";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { SkeletonList } from "@/components/ui/skeleton";
import { StatusTag } from "@/components/ui/status-tag";
import type { Card } from "@/lib/api/board";
import { useFollowUps, useSetFollowUp } from "@/lib/api/follow-ups";
import { leadHref } from "@/lib/routes";
import { useToday } from "./use-today";

/**
 * The link of the row after this one (or before it, for the last), focused once this row has gone,
 * so a keyboard user carries on from where they were instead of from the top of the page.
 */
function focusNeighbour(row: HTMLElement | null) {
  const rows = [...document.querySelectorAll<HTMLElement>("[data-follow-up-row]")];
  const index = row ? rows.indexOf(row) : -1;
  const target = (rows[index + 1] ?? rows[index - 1])?.querySelector<HTMLElement>("a");
  if (target) setTimeout(() => target.focus(), 0);
}

function FollowUpRow({ place, today }: { place: Card; today: string }) {
  const setFollowUp = useSetFollowUp();
  const row = useRef<HTMLLIElement>(null);
  const change = (date: string | null) => {
    focusNeighbour(row.current);
    void setFollowUp(place, date);
  };
  return (
    <li
      ref={row}
      data-follow-up-row
      className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-border px-5 py-3 last:border-b-0"
    >
      <div className="min-w-0 flex-1 basis-56">
        <Link
          href={leadHref(place.id)}
          className="block truncate rounded-sm text-base font-semibold text-fg no-underline hover:underline"
        >
          {place.name}
        </Link>
        <p className="truncate text-sm text-fg-3 first-letter:uppercase">
          {place.category}
          {place.city && ` · ${place.city}`}
          {place.phone_display && ` · ${place.phone_display}`}
        </p>
      </div>
      <StatusTag stage={place.status} />
      <div className="flex items-center gap-2">
        <DatePicker
          label={`Reschedule ${place.name}`}
          value={place.follow_up_at ?? null}
          today={today}
          placeholder="Reschedule"
          onChange={change}
        />
        <Button size="sm" variant="quiet" icon={Check} onClick={() => change(null)}>
          Done
        </Button>
      </div>
    </li>
  );
}

const TITLES = { overdue: "Overdue", today: "Due today", week: "Upcoming, next 7 days" } as const;

function Section({ due, places, today }: { due: keyof typeof TITLES; places: Card[]; today: string }) {
  if (places.length === 0) return null;
  return (
    <section
      aria-labelledby={`due-${due}`}
      className="overflow-hidden rounded-lg border border-border bg-surface"
    >
      <h2
        id={`due-${due}`}
        className="flex items-baseline gap-2 border-b border-border bg-surface-2 px-5 py-2.5 text-sm font-semibold text-fg"
      >
        {TITLES[due]}
        <span className="font-medium text-fg-3 tabular-nums">{places.length}</span>
      </h2>
      <ul>
        {places.map((place) => (
          <FollowUpRow key={place.id} place={place} today={today} />
        ))}
      </ul>
    </section>
  );
}

/**
 * Who to call back: overdue, today and the rest of the week, soonest first, from the browser's own
 * date. Reschedule with the date picker or mark one done; both can be undone from the toast.
 */
export function FollowUpsList() {
  const today = useToday();
  const overdue = useFollowUps("overdue", today);
  const week = useFollowUps("week", today);
  const queries = [overdue, week];

  if (!today || queries.some((query) => query.isPending))
    return <SkeletonList count={4} label="Loading follow-ups" />;
  const failed = queries.find((query) => query.isError);
  if (failed)
    return (
      <ErrorState
        title="Could not load the follow-ups"
        fix={failed.error?.message}
        onRetry={() => queries.forEach((query) => void query.refetch())}
        retrying={queries.some((query) => query.isFetching)}
      />
    );

  const days = week.data?.places ?? [];
  const sections = {
    overdue: overdue.data?.places ?? [],
    today: days.filter((place) => place.follow_up_at === today),
    week: days.filter((place) => place.follow_up_at !== today),
  };
  if (Object.values(sections).every((places) => places.length === 0))
    return (
      <EmptyState
        icon={CalendarCheck}
        title="No follow-ups this week"
        description="Set a follow-up date on a place and it shows here on the day, with anything overdue on top."
      />
    );
  return (
    <div className="grid gap-4">
      {(Object.keys(sections) as (keyof typeof sections)[]).map((due) => (
        <Section key={due} due={due} places={sections[due]} today={today} />
      ))}
    </div>
  );
}
