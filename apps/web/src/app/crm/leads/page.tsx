import type { Metadata } from "next";
import { Suspense } from "react";
import { LeadsView } from "@/components/crm/leads-view";

export const metadata: Metadata = { title: "Leads" };

export default function LeadsPage() {
  // The table reads its filters and sort from the URL, which is only known in the browser.
  return (
    <Suspense>
      <LeadsView />
    </Suspense>
  );
}
