"use client";

import { FollowUpsList } from "@/components/followups/follow-ups-list";
import { PageHeader } from "./page-header";

/** Who to call back: overdue, due today, and the next seven days. */
export function FollowUpsView() {
  return (
    <div className="flex h-full flex-col bg-surface-2">
      <PageHeader title="Follow-ups" />
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-4xl px-4 py-5 md:px-5">
          <FollowUpsList />
        </div>
      </div>
    </div>
  );
}
