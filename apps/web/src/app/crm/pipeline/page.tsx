import type { Metadata } from "next";
import { Suspense } from "react";
import { PipelineView } from "@/components/pipeline/pipeline-view";

export const metadata: Metadata = { title: "Pipeline" };

export default function PipelinePage() {
  // The board reads its filters from the URL, which is only known in the browser.
  return (
    <Suspense>
      <PipelineView />
    </Suspense>
  );
}
