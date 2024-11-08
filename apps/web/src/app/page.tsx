import { redirect } from "next/navigation";
import { MapScreen } from "@/components/shell/map-screen";
import { parseSearch } from "@/lib/parse-search";
import { planHref } from "@/lib/shell-url";

const first = (value: string | string[] | undefined) =>
  (Array.isArray(value) ? value[0] : value)?.trim() ?? "";

export default async function MapPage({ searchParams }: PageProps<"/">) {
  // A search sent before the page hydrated arrives as one phrase: "plumbers in Laval".
  const q = first((await searchParams).q);
  if (q) {
    const { niche, where } = parseSearch(q);
    redirect(niche && where ? planHref(niche, where) : "/");
  }
  return <MapScreen />;
}
