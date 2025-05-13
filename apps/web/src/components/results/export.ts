import type { Prefs } from "@/lib/prefs";

export type ExportFormat = Prefs["exportFormat"];

export const EXPORT_LABELS: Record<ExportFormat, string> = { csv: "CSV", hubspot: "HubSpot", json: "JSON" };

/**
 * The download link for some places: from the run they were found in when there is one (its scores),
 * otherwise from every run, through the pipeline export.
 */
export function exportHref(format: ExportFormat, ids: readonly number[], runId: string | null): string {
  const params = new URLSearchParams({ format });
  if (ids.length) params.set("ids", ids.join(","));
  if (runId) return `/api/runs/${encodeURIComponent(runId)}/export?${params}`;
  params.set("presence", "any");
  return `/api/pipeline/export?${params}`;
}
