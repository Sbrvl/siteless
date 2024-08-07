import Link from "next/link";
import { ErrorState } from "@/components/states/error-state";
import { Button } from "@/components/ui/button";
import type { Health } from "@/lib/api/client";
import { planHref, type SearchFilters } from "@/lib/search";

type PlanErrorProps = {
  message: string;
  niche: string;
  where: string;
  /** The searches demo mode can replay; empty in live mode. */
  examples: NonNullable<Health["demo_searches"]>;
  filters: SearchFilters;
  onRetry: () => void;
};

/**
 * Why the plan failed. A search demo mode has no recording for offers the recorded searches as links
 * instead of the API's list, since trying again cannot help.
 */
export function PlanError({ message, niche, where, examples, filters, onRetry }: PlanErrorProps) {
  const unrecorded = examples.length > 0 && message.startsWith("Demo mode has no recorded plan");
  const fix = unrecorded ? (
    <>
      <p>
        Demo mode has no recorded plan for “{niche} in {where}”. It replays these searches:
      </p>
      <ul className="flex flex-wrap gap-2" aria-label="Recorded searches">
        {examples.map(({ niche: example, region }) => (
          <li key={`${example}|${region}`}>
            <Link className="btn btn-sm" href={planHref({ niche: example, where: region, filters })}>
              {example} in {region}
            </Link>
          </li>
        ))}
      </ul>
      <p>Set LLM_API_KEY and SERPER_API_KEY in .env to plan any search.</p>
    </>
  ) : (
    message
  );
  return (
    <ErrorState title="Could not plan this search" fix={fix}>
      {!unrecorded && (
        <Button size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
      <Link href="/" className="btn btn-ghost btn-sm">
        Change search
      </Link>
    </ErrorState>
  );
}
