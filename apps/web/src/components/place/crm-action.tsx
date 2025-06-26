"use client";

import { UserCheck, UserPlus } from "lucide-react";
import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";
import { CircleAction } from "@/components/ui/circle-action";
import { cx, focusRing } from "@/components/ui/class-names";
import type { Place } from "@/lib/api/client";
import { useCrmMembership } from "@/lib/api/crm";
import { leadHref } from "@/lib/routes";

/** The card's circle: Add to CRM (the s key clicks it), or In CRM, a link to the lead's page. */
export function CrmCircle({ place }: { place: Place }) {
  const { add } = useCrmMembership();
  if (place.crm_added_at)
    return (
      <Link
        href={leadHref(place.id)}
        className={cx(
          "group inline-flex w-16 flex-col items-center gap-1.5 rounded-md py-1 text-xs font-medium text-action no-underline",
          focusRing,
        )}
      >
        <span
          aria-hidden="true"
          className="grid size-10 place-items-center rounded-full border border-action-soft bg-action-soft text-action-strong [&_svg]:size-5"
        >
          <UserCheck />
        </span>
        In CRM
      </Link>
    );
  return (
    <CircleAction
      label="Add to CRM"
      icon={UserPlus}
      data-save
      aria-keyshortcuts="s"
      onClick={() => void add([place.id])}
    />
  );
}

/** The result row's button: Add to CRM, or In CRM with a link to the lead's page. */
export function CrmButton({ place }: { place: Place }) {
  const { add } = useCrmMembership();
  if (place.crm_added_at)
    return (
      <Link href={leadHref(place.id)} className={buttonClasses("quiet", "sm")}>
        <UserCheck aria-hidden="true" />
        In CRM
      </Link>
    );
  return (
    <button
      type="button"
      data-save
      className={buttonClasses("secondary", "sm")}
      onClick={() => void add([place.id])}
    >
      <UserPlus aria-hidden="true" />
      Add to CRM
    </button>
  );
}
