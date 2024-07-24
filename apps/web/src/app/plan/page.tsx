import type { Metadata } from "next";
import { PlanPreview } from "@/components/plan/plan-preview";
import { parseFilters } from "@/lib/search";

export const metadata: Metadata = { title: "Plan" };

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value)?.trim() ?? "";

export default async function PlanPage({ searchParams }: PageProps<"/plan">) {
  const params = await searchParams;
  return (
    <PlanPreview niche={first(params.niche)} where={first(params.where)} filters={parseFilters(params)} />
  );
}
