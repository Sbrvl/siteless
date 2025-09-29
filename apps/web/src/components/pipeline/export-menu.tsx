"use client";

import { Download } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { exportSelection } from "@/lib/api/pipeline";
import { usePrefs, type Prefs } from "@/lib/prefs";
import { showToast } from "@/lib/toast";

type Format = Prefs["exportFormat"];

export const EXPORT_FORMATS: Record<Format, string> = { csv: "CSV", hubspot: "HubSpot CSV", json: "JSON" };
const LAW = "Check the anti-spam law where your leads are before any cold outreach.";

/** Starts a download the API answers with Content-Disposition: attachment, so the page stays. */
export function download(href: string, name = "") {
  const link = document.createElement("a");
  link.href = href;
  link.download = name;
  link.click();
}

/**
 * Exports chosen places through the POST export and saves the file. One export at a time: a second
 * call while one runs does nothing, and `exporting` is true meanwhile, for a busy button.
 */
export function useSelectionExport() {
  const running = useRef(false);
  const [exporting, setExporting] = useState(false);
  const run = useCallback(async (ids: readonly number[], format: Format, options?: { crm?: boolean }) => {
    if (running.current) return;
    running.current = true;
    setExporting(true);
    try {
      const { file, name } = await exportSelection(ids, format, options);
      const url = URL.createObjectURL(file);
      download(url, name);
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (error) {
      showToast({ message: `Could not export: ${error instanceof Error ? error.message : String(error)}` });
    } finally {
      running.current = false;
      setExporting(false);
    }
  }, []);
  return { exporting, run };
}

type ExportMenuProps = {
  onExport: (format: Format) => void;
  label?: string;
  disabled?: boolean;
  loading?: boolean;
};

/** "Export" with the saved default format first; `onExport` fetches the file in that format. */
export function ExportMenu({ onExport, label = "Export", disabled, loading }: ExportMenuProps) {
  const { exportFormat } = usePrefs();
  const formats = [
    exportFormat,
    ...(Object.keys(EXPORT_FORMATS) as Format[]).filter((f) => f !== exportFormat),
  ];
  return (
    <Menu>
      <MenuTrigger asChild>
        <Button size="sm" icon={Download} disabled={disabled} loading={loading}>
          {label}
        </Button>
      </MenuTrigger>
      <MenuContent align="end" className="max-w-72">
        <MenuLabel>Download as</MenuLabel>
        {formats.map((format) => (
          <MenuItem key={format} onSelect={() => onExport(format)}>
            {EXPORT_FORMATS[format]}
          </MenuItem>
        ))}
        <MenuSeparator />
        <p className="px-4 pb-1 text-xs text-fg-3">{LAW}</p>
      </MenuContent>
    </Menu>
  );
}
