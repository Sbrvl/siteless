import type { Metadata } from "next";
import { RunNotFound, RunView } from "@/components/runs/run-view";
import { parseFilters } from "@/lib/search";

export const metadata: Metadata = { title: "Run" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function RunPage({ params, searchParams }: PageProps<"/runs/[id]">) {
  const { id } = await params;
  if (!UUID.test(id)) return <RunNotFound />;
  const query = await searchParams;
  const view = query.view === "map" || query.view === "table" ? query.view : null;
  // Filters chosen with the search open the run's leads already applied.
  return <RunView id={id} search={parseFilters(query)} view={view} />;
}
