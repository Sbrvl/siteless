import Link from "next/link";
import { EmptyState } from "@/components/states/empty-state";

export default function NotFound() {
  return (
    <EmptyState
      title="This page does not exist yet."
      description="Runs, plans and settings arrive with the API. Start from a search for now."
    >
      <Link
        href="/"
        className="inline-flex h-8 items-center rounded-md bg-accent px-3 font-medium text-accent-fg shadow-xs"
      >
        Back to search
      </Link>
    </EmptyState>
  );
}
