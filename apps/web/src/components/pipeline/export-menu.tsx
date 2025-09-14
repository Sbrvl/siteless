"use client";

import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Menu, MenuContent, MenuItem, MenuLabel, MenuSeparator, MenuTrigger } from "@/components/ui/menu";
import { usePrefs, type Prefs } from "@/lib/prefs";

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

type ExportMenuProps = { onExport: (format: Format) => void; label?: string; disabled?: boolean };

/** "Export" with the saved default format first; `onExport` fetches the file in that format. */
export function ExportMenu({ onExport, label = "Export", disabled }: ExportMenuProps) {
  const { exportFormat } = usePrefs();
  const formats = [
    exportFormat,
    ...(Object.keys(EXPORT_FORMATS) as Format[]).filter((f) => f !== exportFormat),
  ];
  return (
    <Menu>
      <MenuTrigger asChild>
        <Button size="sm" icon={Download} disabled={disabled}>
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
