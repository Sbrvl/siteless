"use client";

import { useEffect, useRef, useState } from "react";
import { DownloadIcon } from "@/components/ui/icons";
import { usePrefs, type Prefs } from "@/lib/prefs";

export const EXPORT_LABELS: Record<Prefs["exportFormat"], string> = {
  csv: "CSV",
  hubspot: "HubSpot",
  json: "JSON",
};

/** The download link for a run's leads, or only the given ones. */
export function exportHref(runId: string, format: Prefs["exportFormat"], ids?: number[]) {
  const params = new URLSearchParams({ format });
  if (ids?.length) params.set("ids", ids.join(","));
  return `/api/runs/${runId}/export?${params}`;
}

const LAW = "Check the anti-spam law where your leads are before any cold outreach.";

type ExportMenuProps = {
  runId: string;
  ids?: number[];
  label?: string;
  variant?: "primary" | "secondary" | "inverted";
  /** Opens above the button, for the bulk bar at the bottom of the screen. */
  up?: boolean;
  className?: string;
};
const VARIANTS = { primary: "btn-primary", secondary: "", inverted: "btn-inv" };

/** "Export" opens the three formats, the default one first; the files come from the API. */
export function ExportMenu({
  runId,
  ids,
  label = "Export",
  variant = "secondary",
  up = false,
  className = "",
}: ExportMenuProps) {
  const { exportFormat } = usePrefs();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const formats = [
    exportFormat,
    ...(Object.keys(EXPORT_LABELS) as Prefs["exportFormat"][]).filter((f) => f !== exportFormat),
  ];

  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    const onPointer = (event: PointerEvent) =>
      !root.current?.contains(event.target as Node) && setOpen(false);
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.stopPropagation();
      setOpen(false);
    };
    window.addEventListener("pointerdown", onPointer);
    window.addEventListener("keydown", onKey, true);
    return () => {
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [open]);

  return (
    <div ref={root} className={`relative ${className}`}>
      <button
        type="button"
        className={`btn btn-sm ${VARIANTS[variant]}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-keyshortcuts="e"
        onClick={() => setOpen(!open)}
      >
        <DownloadIcon />
        {label}
      </button>
      {open && (
        <div
          role="menu"
          aria-label="Export format"
          className={`menu right-0 ${up ? "bottom-full mb-1" : "top-full mt-1"}`}
        >
          {formats.map((format) => (
            <a
              key={format}
              role="menuitem"
              className="item"
              href={exportHref(runId, format, ids)}
              download
              title={LAW}
              onClick={() => setOpen(false)}
            >
              {EXPORT_LABELS[format]}
              {format === exportFormat && <span className="aside">default</span>}
            </a>
          ))}
          <hr />
          <p className="label max-w-56 whitespace-normal">{LAW}</p>
        </div>
      )}
    </div>
  );
}
