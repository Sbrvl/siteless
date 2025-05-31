import type { ReactNode } from "react";
import { AlertIcon } from "@/components/ui/icons";

type ErrorStateProps = {
  title: string;
  /** What to do about it, e.g. "Set LLM_API_KEY in .env". Never a generic apology. */
  fix: ReactNode;
  children?: ReactNode;
};

/** The callout: a hairline box with the danger icon and title, the exact fix, then the actions. */
export function ErrorState({ title, fix, children }: ErrorStateProps) {
  return (
    <div role="alert" className="callout">
      <AlertIcon />
      <div className="grid gap-1">
        <h3>{title}</h3>
        <div className="grid gap-2 text-fg-2">{fix}</div>
        {children && <div className="mt-1 flex flex-wrap items-center gap-2">{children}</div>}
      </div>
    </div>
  );
}
