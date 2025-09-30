"use client";

import { boardExportHref, type BoardFilters } from "@/lib/api/pipeline";
import { BoardToolbar } from "./board-toolbar";
import { download, ExportMenu } from "./export-menu";

type PipelineHeaderProps = {
  filters: BoardFilters;
  total: number | undefined;
  onFilters: (change: Partial<BoardFilters>) => void;
};

/** Title and count, the board's filters, and its export. */
export function PipelineHeader({ filters, total, onFilters }: PipelineHeaderProps) {
  return (
    <header className="border-b border-border bg-surface">
      <div className="flex h-14 items-center gap-3 px-4 md:px-5">
        <h1 className="text-xl font-semibold text-fg">Pipeline</h1>
        {total !== undefined && (
          <span className="text-sm text-fg-3 tabular-nums">
            {total} {total === 1 ? "place" : "places"}
          </span>
        )}
        <div className="ml-auto flex items-center gap-2">
          <div className="hidden md:block">
            <BoardToolbar filters={filters} onChange={onFilters} />
          </div>
          <ExportMenu onExport={(format) => download(boardExportHref(filters, format))} disabled={!total} />
        </div>
      </div>
      <div className="md:hidden">
        <BoardToolbar filters={filters} onChange={onFilters} />
      </div>
    </header>
  );
}
