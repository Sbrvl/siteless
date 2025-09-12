"use client";

import { Clock } from "lucide-react";
import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";
import { CRM } from "@/lib/routes";
import { useFollowUps } from "@/lib/api/follow-ups";
import { useToday } from "./use-today";

/** Overdue and due-today follow-ups: their count and the first names. Zero while loading. */
export function useDueNow() {
  const today = useToday();
  const overdue = useFollowUps("overdue", today);
  const due = useFollowUps("today", today);
  const places = [...(overdue.data?.places ?? []), ...(due.data?.places ?? [])];
  return { count: (overdue.data?.count ?? 0) + (due.data?.count ?? 0), places };
}

/** A slim line over the board when calls are due today or overdue; it links to the follow-ups. */
export function DueStrip() {
  const { count, places } = useDueNow();
  if (count === 0) return null;
  const names = places.slice(0, 2).map((place) => place.name);
  const rest = count - names.length;
  return (
    <div className="mx-4 mt-3 flex items-center gap-3 rounded-lg border border-border bg-surface py-1.5 pr-1.5 pl-3 md:mx-5">
      <Clock aria-hidden="true" className="size-4 shrink-0 text-fg" />
      <p className="min-w-0 flex-1 truncate text-sm text-fg-2">
        <b className="font-semibold text-fg">
          {count} {count === 1 ? "follow-up" : "follow-ups"} due
        </b>
        <span className="hidden sm:inline">
          {" · "}
          {names.join(", ")}
          {rest > 0 && ` and ${rest} more`}
        </span>
      </p>
      <Link href={CRM.followUps} className={buttonClasses("quiet", "sm")}>
        Review
      </Link>
    </div>
  );
}
