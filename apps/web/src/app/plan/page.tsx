import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PlanPreview } from "@/components/plan/plan-preview";
import { parseSearch } from "@/lib/parse-search";
import { parseFilters, planHref } from "@/lib/search";

export const metadata: Metadata = { title: "Plan" };

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value)?.trim() ?? "";

export default async function PlanPage({ searchParams }: PageProps<"/plan">) {
  const params = await searchParams;
  const niche = first(params.niche);
  const where = first(params.where);
  const filters = parseFilters(params);
  // A search sent before hydration arrives whole in niche ("plumbers in Laval").
  if (!where) {
    const parsed = parseSearch(niche);
    if (parsed.where) redirect(planHref({ ...parsed, filters }));
  }
  return <PlanPreview niche={niche} where={where} filters={filters} />;
}
