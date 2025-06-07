import { redirect } from "next/navigation";
import { parseSearch } from "@/lib/parse-search";
import { planHref } from "@/lib/shell-url";

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value)?.trim() ?? "";

/** Old plan links open the plan on the map. */
export default async function PlanPage({ searchParams }: PageProps<"/plan">) {
  const params = await searchParams;
  const where = first(params.where);
  const parsed = where ? { niche: first(params.niche), where } : parseSearch(first(params.niche));
  redirect(parsed.niche && parsed.where ? planHref(parsed.niche, parsed.where) : "/");
}
