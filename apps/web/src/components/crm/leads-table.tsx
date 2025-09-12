"use client";

import { ArrowDown, ArrowUp, Star } from "lucide-react";
import Link from "next/link";
import type { KeyboardEvent } from "react";
import { FollowUpChip } from "@/components/followups/follow-up-chip";
import { categoryLabel } from "@/components/results/category";
import { cx, focusRing } from "@/components/ui/class-names";
import { PresenceLabel } from "@/components/ui/presence-label";
import { StatusTag, STAGES, type Stage } from "@/components/ui/status-tag";
import { isPlainKey } from "@/lib/keyboard";
import { timeAgo } from "@/lib/format";
import { leadHref } from "@/lib/routes";
import type { CrmLead, LeadSort, LeadsQuery } from "./leads-query";

type Column = { sort: LeadSort; label: string; className?: string };

// Narrow screens keep name, status and follow-up; the rest come back from md up.
const WIDE = "max-md:hidden";
const COLUMNS: Column[] = [
  { sort: "name", label: "Name" },
  { sort: "category", label: "Trade", className: WIDE },
  { sort: "city", label: "City", className: WIDE },
  { sort: "status", label: "Status" },
  { sort: "rating", label: "Rating", className: WIDE },
  { sort: "phone", label: "Phone", className: "max-lg:hidden" },
  { sort: "activity", label: "Last activity", className: WIDE },
  { sort: "follow_up", label: "Next follow-up" },
];

const NEXT = new Set(["ArrowDown", "j"]);
const PREVIOUS = new Set(["ArrowUp", "k"]);
const STAGE_KEYS: Record<string, Stage> = Object.fromEntries(
  STAGES.map((stage, index) => [String(index + 1), stage.value]),
);

const rowLink = (row: Element | null | undefined) => row?.querySelector<HTMLElement>("a[data-lead-link]");

type LeadsTableProps = {
  leads: CrmLead[];
  query: LeadsQuery;
  today: string;
  selected: ReadonlySet<number>;
  singleKeys: boolean;
  onSort: (sort: LeadSort) => void;
  onToggle: (id: number) => void;
  onToggleAll: (on: boolean) => void;
  onStage: (ids: number[], stage: Stage) => void;
};

/**
 * The leads as a sortable table. ↑ ↓ (or j k) move between rows, x selects the focused one, Enter
 * opens it, and 1 to 5 set the stage of the selection, or of the focused row when none is selected.
 */
export function LeadsTable({
  leads,
  query,
  today,
  selected,
  singleKeys,
  onSort,
  onToggle,
  onToggleAll,
  onStage,
}: LeadsTableProps) {
  const allOn = leads.length > 0 && leads.every((lead) => selected.has(lead.id));
  const someOn = !allOn && leads.some((lead) => selected.has(lead.id));

  const onKeyDown = (event: KeyboardEvent<HTMLTableSectionElement>) => {
    if (!isPlainKey(event.nativeEvent)) return;
    const row = (event.target as HTMLElement).closest<HTMLTableRowElement>("tr[data-lead]");
    if (!row) return;
    const id = Number(row.dataset.lead);
    const letters = singleKeys || !/^[a-z0-9]$/.test(event.key);
    if (!letters) return;
    if (NEXT.has(event.key) || PREVIOUS.has(event.key)) {
      event.preventDefault();
      const target = NEXT.has(event.key) ? row.nextElementSibling : row.previousElementSibling;
      rowLink(target)?.focus();
    } else if (event.key === "x") {
      event.preventDefault();
      onToggle(id);
    } else if (STAGE_KEYS[event.key]) {
      event.preventDefault();
      onStage(selected.size ? [...selected] : [id], STAGE_KEYS[event.key]);
    }
  };

  return (
    <table className="w-full border-separate border-spacing-0 text-sm">
      <caption className="sr-only">
        Leads in the CRM, sorted by{" "}
        {COLUMNS.find((column) => column.sort === query.sort)?.label.toLowerCase()},{" "}
        {query.desc ? "descending" : "ascending"}
      </caption>
      <thead className="sticky top-0 z-10 bg-surface-2">
        <tr>
          <th scope="col" className="w-10 border-b border-border py-2 pl-4 md:pl-5">
            <input
              type="checkbox"
              aria-label="Select every lead shown"
              checked={allOn}
              ref={(box) => {
                if (box) box.indeterminate = someOn;
              }}
              onChange={(event) => onToggleAll(event.target.checked)}
              className="size-4 cursor-pointer align-middle accent-(--action)"
            />
          </th>
          {COLUMNS.map((column) => {
            const active = query.sort === column.sort;
            const Arrow = query.desc ? ArrowDown : ArrowUp;
            return (
              <th
                key={column.sort}
                scope="col"
                aria-sort={active ? (query.desc ? "descending" : "ascending") : undefined}
                className={cx("border-b border-border px-3 py-0 text-left font-medium", column.className)}
              >
                <button
                  type="button"
                  onClick={() => onSort(column.sort)}
                  className={cx(
                    "-mx-1.5 inline-flex h-9 items-center gap-1 rounded-sm px-1.5 text-xs whitespace-nowrap",
                    active ? "text-fg" : "text-fg-3 hover:text-fg",
                    focusRing,
                  )}
                >
                  {column.label}
                  {active && <Arrow aria-hidden="true" className="size-3.5" />}
                </button>
              </th>
            );
          })}
        </tr>
      </thead>
      <tbody onKeyDown={onKeyDown}>
        {leads.map((lead) => (
          <LeadRow
            key={lead.id}
            lead={lead}
            today={today}
            selected={selected.has(lead.id)}
            onToggle={() => onToggle(lead.id)}
          />
        ))}
      </tbody>
    </table>
  );
}

const CELL = "border-b border-border px-3 py-2 align-middle";

function LeadRow({
  lead,
  today,
  selected,
  onToggle,
}: {
  lead: CrmLead;
  today: string;
  selected: boolean;
  onToggle: () => void;
}) {
  const activity = lead.last_activity_at ?? lead.crm_added_at;
  return (
    <tr
      data-lead={lead.id}
      className={cx(
        "group",
        selected ? "bg-action-soft/60" : "hover:bg-surface-2",
        "has-[a:focus-visible]:bg-surface-2",
      )}
    >
      <td className={cx(CELL, "w-10 pl-4 md:pl-5")}>
        <input
          type="checkbox"
          aria-label={`Select ${lead.name}`}
          checked={selected}
          onChange={onToggle}
          className="size-4 cursor-pointer align-middle accent-(--action)"
        />
      </td>
      <td className={cx(CELL, "max-w-72 min-w-44")}>
        <Link
          href={leadHref(lead.id)}
          data-lead-link
          className={cx(
            "block truncate rounded-sm font-semibold text-fg no-underline hover:underline",
            focusRing,
          )}
        >
          {lead.name}
        </Link>
        <PresenceLabel presence={lead.presence} className="text-xs [&_svg]:size-3.5" />
      </td>
      <td className={cx(CELL, WIDE, "whitespace-nowrap text-fg-2")}>{categoryLabel(lead.category)}</td>
      <td className={cx(CELL, WIDE, "max-w-40 truncate text-fg-2")}>{lead.city || "—"}</td>
      <td className={CELL}>
        <StatusTag stage={lead.status} />
      </td>
      <td className={cx(CELL, WIDE, "whitespace-nowrap text-fg-2 tabular-nums")}>
        {lead.rating === null ? (
          <span className="text-fg-3">—</span>
        ) : (
          <span
            role="img"
            aria-label={`Rated ${lead.rating.toFixed(1)}, ${lead.review_count} reviews`}
            className="inline-flex items-center gap-1"
          >
            {lead.rating.toFixed(1)}
            <Star aria-hidden="true" className="size-3.5 fill-star text-star" strokeWidth={0} />
            <span className="text-fg-3">({lead.review_count})</span>
          </span>
        )}
      </td>
      <td className={cx(CELL, "whitespace-nowrap text-fg-2 tabular-nums max-lg:hidden")}>
        {lead.phone_e164 ? (
          <a
            href={`tel:${lead.phone_e164}`}
            className={cx("rounded-sm text-fg-2 no-underline hover:text-action", focusRing)}
          >
            {lead.phone_display ?? lead.phone}
          </a>
        ) : (
          <span className="text-fg-3">—</span>
        )}
      </td>
      <td className={cx(CELL, WIDE, "whitespace-nowrap text-fg-3")}>{activity ? timeAgo(activity) : "—"}</td>
      <td className={cx(CELL, "whitespace-nowrap")}>
        {lead.follow_up_at ? (
          <FollowUpChip date={lead.follow_up_at} today={today} />
        ) : (
          <span className="text-fg-3">—</span>
        )}
      </td>
    </tr>
  );
}
