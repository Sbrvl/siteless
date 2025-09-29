import type { Prefs } from "@/lib/prefs";

export type ExportFormat = Prefs["exportFormat"];

export const EXPORT_LABELS: Record<ExportFormat, string> = { csv: "CSV", hubspot: "HubSpot", json: "JSON" };

/** The download link for some places of a run, with the run's scores; none picked means the whole run. */
export function runExportHref(format: ExportFormat, ids: readonly number[], runId: string): string {
  const params = new URLSearchParams({ format });
  if (ids.length) params.set("ids", ids.join(","));
  return `/api/runs/${encodeURIComponent(runId)}/export?${params}`;
}
