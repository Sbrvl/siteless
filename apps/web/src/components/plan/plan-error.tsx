import { runLabel } from "@/lib/format";
import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";
import { ErrorState } from "@/components/ui/error-state";
import type { Health } from "@/lib/api/client";
import { planHref } from "@/lib/shell-url";

type PlanErrorProps = {
  message: string;
  /** The searches demo mode can replay; empty in live mode. */
  examples: NonNullable<Health["demo_searches"]>;
  onRetry: () => void;
};

/**
 * Why the plan failed. A search demo mode has no recording for offers the recorded searches as links
 * instead, since trying again cannot help.
 */
export function PlanError({ message, examples, onRetry }: PlanErrorProps) {
  const unrecorded = examples.length > 0 && message.startsWith("Demo mode has no recorded");
  const fix = unrecorded ? (
    <>
      <p>{message.split(". ")[0]}. It replays these searches:</p>
      <ul className="flex flex-wrap gap-2" aria-label="Recorded searches">
        {examples.map(({ niche, region }) => (
          <li key={`${niche}|${region}`}>
            <Link className={buttonClasses("secondary", "sm")} href={planHref(niche, region)}>
              {runLabel({ niche, region })}
            </Link>
          </li>
        ))}
      </ul>
      <p>Set DEMO_MODE=false in .env to plan any search for free.</p>
    </>
  ) : (
    message
  );
  return (
    <ErrorState title="Could not plan this search" fix={fix} onRetry={unrecorded ? undefined : onRetry}>
      <Link href="/" className={buttonClasses("quiet", "sm")}>
        Change search
      </Link>
    </ErrorState>
  );
}
