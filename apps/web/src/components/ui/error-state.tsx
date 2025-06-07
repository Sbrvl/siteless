import { CircleAlert, RotateCw } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "./button";

type ErrorStateProps = {
  title: string;
  /** What to do about it, e.g. "Set LLM_API_KEY in .env". Never a generic apology. */
  fix: ReactNode;
  /** Shows a Retry button; leave out when retrying cannot help. */
  onRetry?: () => void;
  retrying?: boolean;
  /** Other actions, after Retry. */
  children?: ReactNode;
};

/** An error with its fix and a retry. Neutral, not red: red marks leads, and an error is not one. */
export function ErrorState({ title, fix, onRetry, retrying = false, children }: ErrorStateProps) {
  return (
    <div role="alert" className="flex gap-3 rounded-lg border border-border bg-surface p-4">
      <CircleAlert aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-fg-2" />
      <div className="grid min-w-0 flex-1 gap-1">
        <h3 className="text-base font-semibold text-fg">{title}</h3>
        <div className="grid gap-2 text-sm text-fg-2">{fix}</div>
        {(onRetry || children) && (
          <div className="mt-2 flex flex-wrap items-center gap-2">
            {onRetry && (
              <Button size="sm" icon={RotateCw} loading={retrying} onClick={onRetry}>
                Retry
              </Button>
            )}
            {children}
          </div>
        )}
      </div>
    </div>
  );
}
