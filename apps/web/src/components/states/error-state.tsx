import type { ReactNode } from "react";
import { AlertIcon } from "@/components/ui/icons";

type ErrorStateProps = {
  title: string;
  /** What to do about it, e.g. "Update the key in Settings." Never a generic apology. */
  fix: string;
  children?: ReactNode;
};

export function ErrorState({ title, fix, children }: ErrorStateProps) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-lg border border-border bg-surface p-4">
      <AlertIcon className="mt-0.5 shrink-0 text-danger" />
      <div className="flex flex-col gap-1">
        <p className="font-medium text-text">{title}</p>
        <p className="text-muted">{fix}</p>
        {children && <div className="mt-2 flex gap-2">{children}</div>}
      </div>
    </div>
  );
}
