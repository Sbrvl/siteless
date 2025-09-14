"use client";

import { Map as MapIcon, SearchX } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useToday } from "@/components/followups/use-today";
import { BulkBar } from "@/components/pipeline/bulk-bar";
import { download, ExportMenu } from "@/components/pipeline/export-menu";
import { Button, buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { SkeletonList } from "@/components/ui/skeleton";
import { useCrmLeads } from "@/lib/api/crm";
import { useLists } from "@/lib/api/lists";
import { boardExportHref, exportSelection } from "@/lib/api/pipeline";
import { useStatusChange } from "@/lib/api/status";
import { usePrefs, type Prefs } from "@/lib/prefs";
import { showToast } from "@/lib/toast";
import { LeadsTable } from "./leads-table";
import { LeadsToolbar } from "./leads-toolbar";
import {
  exportScope,
  leadsSearch,
  readLeadsQuery,
  tradesOf,
  visibleLeads,
  type LeadSort,
  type LeadsQuery,
} from "./leads-query";
import { PageHeader } from "./page-header";

/** The leads table's view from the URL, and a way to change it without a history entry per filter. */
function useLeadsQuery() {
  const params = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const query = useMemo(() => readLeadsQuery(new URLSearchParams(params.toString())), [params]);
  const update = useCallback(
    (change: Partial<LeadsQuery>) =>
      router.replace(`${pathname}${leadsSearch({ ...query, ...change })}`, { scroll: false }),
    [pathname, router, query],
  );
  return { query, update };
}

// A new column starts in its natural order: text and dates A to Z or soonest first, numbers and
// recency highest first.
const ASCENDING: ReadonlySet<LeadSort> = new Set([
  "name",
  "category",
  "city",
  "phone",
  "status",
  "follow_up",
]);

const EVERY_PLACE = { presence: "any", listId: null, q: "" } as const;

/** Every place in the CRM as a table: search, filter, sort, select, and act on the selection. */
export function LeadsView() {
  const { query, update } = useLeadsQuery();
  const leads = useCrmLeads();
  const lists = useLists().data ?? [];
  const today = useToday();
  const mark = useStatusChange();
  const { singleKeys } = usePrefs();
  const [picked, setPicked] = useState<ReadonlySet<number>>(new Set());

  const all = useMemo(() => leads.data ?? [], [leads.data]);
  const rows = useMemo(() => visibleLeads(all, query), [all, query]);
  // Actions reach only the selected rows still on screen.
  const selected = useMemo(
    () => new Set(rows.filter((lead) => picked.has(lead.id)).map((lead) => lead.id)),
    [rows, picked],
  );
  const clear = () => setPicked(new Set());
  const toggle = (id: number) =>
    setPicked((current) => {
      const next = new Set(current);
      if (!next.delete(id)) next.add(id);
      return next;
    });
  const onSort = (sort: LeadSort) =>
    update(sort === query.sort ? { desc: !query.desc } : { sort, desc: !ASCENDING.has(sort) });

  useEffect(() => {
    if (picked.size === 0) return;
    const onKey = (event: KeyboardEvent) =>
      event.key === "Escape" && !event.defaultPrevented && setPicked(new Set());
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [picked.size]);

  const scope = exportScope(all, rows, selected);
  const onExport = (format: Prefs["exportFormat"]) => {
    if (!scope.ids) return download(boardExportHref(EVERY_PLACE, format));
    exportSelection(scope.ids, format).then(
      ({ file, name }) => {
        const url = URL.createObjectURL(file);
        download(url, name);
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      (error: unknown) =>
        showToast({ message: `Could not export: ${error instanceof Error ? error.message : String(error)}` }),
    );
  };

  const body = () => {
    if (leads.isPending || !today) return <SkeletonList count={8} label="Loading the leads" />;
    if (leads.isError)
      return (
        <div className="mx-auto mt-10 w-full max-w-md px-4">
          <ErrorState
            title="Could not load the leads"
            fix={leads.error.message}
            onRetry={() => void leads.refetch()}
            retrying={leads.isFetching}
          />
        </div>
      );
    if (all.length === 0)
      return (
        <EmptyState
          icon={MapIcon}
          title="Nothing in the CRM yet"
          description="Search the map in Find, then add the places worth a call. They land here."
        >
          <Link href="/" className={buttonClasses("primary", "sm")}>
            Find leads
          </Link>
        </EmptyState>
      );
    if (rows.length === 0)
      return (
        <EmptyState
          icon={SearchX}
          title="No leads match"
          description="Try other words, or clear the filters."
        >
          <Button size="sm" onClick={() => update({ q: "", status: null, list: null, trade: null })}>
            Clear the filters
          </Button>
        </EmptyState>
      );
    return (
      <LeadsTable
        leads={rows}
        query={query}
        today={today}
        selected={selected}
        singleKeys={singleKeys}
        onSort={onSort}
        onToggle={toggle}
        onToggleAll={(on) => setPicked(on ? new Set(rows.map((lead) => lead.id)) : new Set())}
        onStage={(ids, stage) => void mark(ids, stage)}
      />
    );
  };

  const count =
    leads.data && (rows.length === all.length ? `${all.length}` : `${rows.length} of ${all.length}`);
  return (
    <div className="flex h-full flex-col bg-surface">
      <PageHeader title="Leads" count={count}>
        <ExportMenu onExport={onExport} label={scope.label} disabled={rows.length === 0} />
      </PageHeader>
      <LeadsToolbar query={query} lists={lists} trades={tradesOf(all)} onChange={update} />
      <div className="min-h-0 flex-1 overflow-auto pb-24">{body()}</div>
      {selected.size > 0 && (
        <BulkBar
          ids={[...selected]}
          onMove={(stage) => {
            void mark([...selected], stage);
            clear();
          }}
          onClear={clear}
        />
      )}
    </div>
  );
}
