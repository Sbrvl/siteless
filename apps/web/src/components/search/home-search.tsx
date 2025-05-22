"use client";

import { useRouter } from "next/navigation";
import { parseSearch } from "@/lib/parse-search";
import { DEFAULT_FILTERS, planHref } from "@/lib/search";
import { SmartSearchBar } from "./smart-search-bar";

const EXAMPLES = ["plumbers in Laval", "coiffeurs à Sherbrooke", "bakeries in Halifax"];

/** The search bar and example chips on the home page. Both go to the plan step. */
export function HomeSearch() {
  const router = useRouter();

  return (
    <div className="flex w-full flex-col items-center gap-3">
      <SmartSearchBar onSearch={(request) => router.push(planHref(request))} />
      <div className="flex flex-wrap items-center justify-center gap-2">
        <span className="text-small text-muted">Try</span>
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            onClick={() => router.push(planHref({ ...parseSearch(example), filters: DEFAULT_FILTERS }))}
            className="rounded-full border border-border bg-surface px-3 py-1 text-small text-text transition-colors duration-(--dur-fast) hover:border-border-hover hover:bg-surface-hover"
          >
            {example}
          </button>
        ))}
      </div>
    </div>
  );
}
