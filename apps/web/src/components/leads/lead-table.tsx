"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { ExportMenu } from "@/components/runs/export-menu";
import { CloseIcon, ColumnsIcon } from "@/components/ui/icons";
import type { Lead, PlaceStatus } from "@/lib/api/client";
import type { StatusSaving } from "@/lib/api/status";
import { formatWhen } from "@/lib/format";
import { shortUrl } from "@/lib/links";
import { setPrefs, usePrefs } from "@/lib/prefs";
import { PresenceBadge, Score, TRIAGE, TriageStatus } from "./presence-badge";

type Column = { id: string; label: string; numeric?: boolean; cell: (lead: Lead) => ReactNode };

export const COLUMNS: Column[] = [
  { id: "score", label: "Score", numeric: true, cell: (lead) => <Score score={lead.score} /> },
  { id: "name", label: "Name", cell: (lead) => lead.name },
  { id: "presence", label: "Presence", cell: (lead) => <PresenceBadge presence={lead.presence} /> },
  { id: "rating", label: "Rating", numeric: true, cell: (lead) => lead.rating?.toFixed(1) ?? "—" },
  { id: "reviews", label: "Reviews", numeric: true, cell: (lead) => lead.review_count },
  { id: "category", label: "Category", cell: (lead) => <span className="text-fg-2">{lead.category}</span> },
  { id: "city", label: "City", cell: (lead) => lead.city || "—" },
  {
    id: "phone",
    label: "Phone",
    cell: (lead) => <span className="mono text-fg-2">{lead.phone_display ?? lead.phone ?? "—"}</span>,
  },
  { id: "status", label: "Status", cell: (lead) => <TriageStatus status={lead.status} /> },
  { id: "address", label: "Address", cell: (lead) => lead.address },
  { id: "website", label: "Website", cell: (lead) => (lead.website ? shortUrl(lead.website) : "—") },
  { id: "first_seen", label: "First seen", cell: (lead) => formatWhen(lead.first_seen_at) },
];
const DEFAULT_COLUMNS = [
  "score",
  "name",
  "presence",
  "rating",
  "reviews",
  "category",
  "city",
  "phone",
  "status",
];
// Kept on small screens, where the rest would scroll sideways under the thumb.
const MOBILE_COLUMNS = new Set(["score", "name", "presence"]);

/** Columns menu: tick which columns show; saved in this browser. Score and name always show. */
export function ColumnMenu() {
  const { columns } = usePrefs();
  const shown = columns ?? DEFAULT_COLUMNS;
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) =>
      !root.current?.contains(event.target as Node) && setOpen(false);
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setOpen(false);
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div ref={root} className="hide-m relative">
      <button type="button" className="btn btn-sm" aria-expanded={open} onClick={() => setOpen(!open)}>
        <ColumnsIcon />
        Columns
      </button>
      {open && (
        <div role="group" aria-label="Columns" className="menu top-full right-0 mt-1">
          {COLUMNS.filter((column) => column.id !== "score" && column.id !== "name").map((column) => (
            <label key={column.id} className="item">
              <input
                type="checkbox"
                className="check"
                checked={shown.includes(column.id)}
                onChange={() =>
                  setPrefs({
                    columns: shown.includes(column.id)
                      ? shown.filter((id) => id !== column.id)
                      : COLUMNS.map((c) => c.id).filter((id) => id === column.id || shown.includes(id)),
                  })
                }
              />
              {column.label}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

type LeadTableProps = {
  leads: Lead[];
  picked: ReadonlySet<number>;
  onPick: (picked: Set<number>) => void;
  cursorId: number | null;
  onOpen: (id: number) => void;
  openId: number | null;
};

/** The dense table: checkboxes with shift-click ranges, a three-state header box, chosen columns. */
export function LeadTable({ leads, picked, onPick, cursorId, onOpen, openId }: LeadTableProps) {
  const { columns } = usePrefs();
  const shown = COLUMNS.filter(
    (column) =>
      (columns ?? DEFAULT_COLUMNS).includes(column.id) || column.id === "score" || column.id === "name",
  );
  // The last row clicked, by id: rows move as leads arrive or the sort changes.
  const anchor = useRef<number | null>(null);
  const header = useRef<HTMLInputElement>(null);
  const pickedHere = leads.filter((lead) => picked.has(lead.id)).length;
  const all = leads.length > 0 && pickedHere === leads.length;

  useEffect(() => {
    if (header.current) header.current.indeterminate = pickedHere > 0 && !all;
  }, [pickedHere, all]);

  useEffect(() => {
    if (cursorId === null) return;
    document.querySelector(`tr[data-lead-id="${cursorId}"]`)?.scrollIntoView?.({ block: "nearest" });
  }, [cursorId]);

  const pick = (index: number, shift: boolean) => {
    const next = new Set(picked);
    const id = leads[index].id;
    const on = !picked.has(id);
    const at = shift ? leads.findIndex((lead) => lead.id === anchor.current) : -1;
    const [from, to] = at === -1 ? [index, index] : [Math.min(at, index), Math.max(at, index)];
    for (const lead of leads.slice(from, to + 1)) {
      if (on) next.add(lead.id);
      else next.delete(lead.id);
    }
    anchor.current = id;
    onPick(next);
  };

  return (
    <table className="table">
      <thead>
        <tr>
          <th className="cb">
            <input
              ref={header}
              type="checkbox"
              className="check"
              aria-label={all ? "Clear the selection" : "Select every lead shown"}
              checked={all}
              onChange={() => onPick(all ? new Set() : new Set(leads.map((lead) => lead.id)))}
            />
          </th>
          {shown.map((column) => (
            <th
              key={column.id}
              className={`${column.numeric ? "r" : ""} ${MOBILE_COLUMNS.has(column.id) ? "" : "hide-m"}`}
            >
              {column.label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {leads.map((lead, index) => (
          <tr
            key={lead.id}
            data-lead-id={lead.id}
            className={`${picked.has(lead.id) ? "picked" : ""} ${lead.id === cursorId ? "cursor" : ""}`}
            aria-selected={picked.has(lead.id)}
            onClick={(event) => {
              if ((event.target as HTMLElement).closest("input,button,a")) return;
              onOpen(lead.id);
            }}
          >
            <td className="cb">
              <input
                type="checkbox"
                className="check"
                aria-label={`Select ${lead.name}`}
                checked={picked.has(lead.id)}
                onClick={(event) => {
                  event.preventDefault();
                  pick(index, event.shiftKey);
                }}
                onChange={() => {}}
              />
            </td>
            {shown.map((column) => (
              <td
                key={column.id}
                className={`${column.numeric ? "num r" : ""} ${column.id === "name" ? "name" : ""} ${column.id === "address" ? "addr" : ""} ${MOBILE_COLUMNS.has(column.id) ? "" : "hide-m"}`}
              >
                {column.id === "name" ? (
                  <button
                    type="button"
                    className="rowlink"
                    aria-current={lead.id === openId ? "true" : undefined}
                    onClick={() => onOpen(lead.id)}
                  >
                    {lead.name}
                  </button>
                ) : (
                  column.cell(lead)
                )}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

const BULK: PlaceStatus[] = ["contacted", "meeting", "won", "lost"];

type BulkBarProps = {
  runId: string;
  picked: number[];
  saving: StatusSaving;
  onStatus: (status: PlaceStatus) => void;
  onClear: () => void;
};

/** The floating ink bar for the selection: four statuses, export of just these, clear. */
export function BulkBar({ runId, picked, saving, onStatus, onClear }: BulkBarProps) {
  if (picked.length === 0) return null;
  return (
    <div className="bulk" role="toolbar" aria-label="Bulk actions">
      <span className="n" aria-live="polite">
        {saving ? `Marking ${saving.count} ${TRIAGE[saving.status].label}…` : `${picked.length} selected`}
      </span>
      {BULK.map((status) => {
        const { label, Icon } = TRIAGE[status];
        return (
          <button
            key={status}
            type="button"
            className="btn btn-sm btn-inv"
            disabled={saving !== null}
            onClick={() => onStatus(status)}
          >
            <Icon />
            {label}
          </button>
        );
      })}
      <span className="vr" />
      <ExportMenu runId={runId} ids={picked} label="Export selected" variant="inverted" up />
      <button
        type="button"
        className="btn btn-sm btn-inv ghost btn-icon"
        aria-label="Clear selection"
        onClick={onClear}
      >
        <CloseIcon />
      </button>
    </div>
  );
}
