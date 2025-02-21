import Link from "next/link";
import { EmptyState } from "@/components/ui/empty-state";

export default function NotFound() {
  return (
    <EmptyState
      title="This page does not exist."
      description="The link may be old, or the run was deleted. Start from a new search."
    >
      <Link href="/" className="btn btn-primary btn-sm">
        Back to search
      </Link>
    </EmptyState>
  );
}
