import type { Metadata } from "next";
import { RunView } from "@/components/runs/run-view";
import { parseFilters } from "@/lib/search";

export const metadata: Metadata = { title: "Run" };

export default async function RunPage({ params, searchParams }: PageProps<"/runs/[id]">) {
  const { id } = await params;
  // Filters chosen with the search open the run's lead list already applied.
  return <RunView id={id} search={parseFilters(await searchParams)} />;
}
