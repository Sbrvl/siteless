"use client";

import { Tab, TabList } from "@/components/ui/tabs";
import { boardExportHref, type BoardFilters } from "@/lib/api/pipeline";
import { BoardToolbar } from "./board-toolbar";
import { ExportMenu } from "./export-menu";
import type { BoardView } from "./use-board-params";

type PipelineHeaderProps = {
  filters: BoardFilters;
  view: BoardView;
  total: number | undefined;
  dueCount: number;
  onFilters: (change: Partial<BoardFilters>) => void;
};

/** Title and count, the board's filters and export (board view only), and the Board · Follow-ups tabs. */
export function PipelineHeader({ filters, view, total, dueCount, onFilters }: PipelineHeaderProps) {
  const board = view === "board";
  return (
    <header className="border-b border-border bg-surface">
      <div className="flex h-12 items-center gap-3 px-4 pt-3 md:px-5">
        <h1 className="text-xl font-semibold text-fg">Pipeline</h1>
        {total !== undefined && (
          <span className="text-sm text-fg-3 tabular-nums">
            {total} {total === 1 ? "place" : "places"}
          </span>
        )}
        {board && (
          <div className="ml-auto flex items-center gap-2">
            <div className="hidden md:block">
              <BoardToolbar filters={filters} onChange={onFilters} />
            </div>
            <ExportMenu href={(format) => boardExportHref(filters, format)} disabled={!total} />
          </div>
        )}
      </div>
      {board && (
        <div className="md:hidden">
          <BoardToolbar filters={filters} onChange={onFilters} />
        </div>
      )}
      <TabList aria-label="Pipeline view" className="border-b-0 px-2 md:px-3">
        <Tab value="board" className="flex-none px-3">
          Board
        </Tab>
        <Tab value="follow-ups" className="flex-none px-3">
          Follow-ups
          {dueCount > 0 && (
            <span className="ml-1.5 tabular-nums">
              {dueCount}
              <span className="sr-only"> due</span>
            </span>
          )}
        </Tab>
      </TabList>
    </header>
  );
}
