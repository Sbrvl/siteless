import { MapPinOff } from "lucide-react";
import Link from "next/link";
import { buttonClasses } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";

export default function NotFound() {
  return (
    <main id="main" className="grid h-dvh place-items-center bg-bg p-6">
      <EmptyState
        icon={MapPinOff}
        title="This page does not exist"
        description="The link may be old. Start again from the map."
      >
        <Link href="/" className={buttonClasses("primary", "sm")}>
          Back to the map
        </Link>
      </EmptyState>
    </main>
  );
}
