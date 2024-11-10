"use client";

import { MapPin, SearchX } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { ErrorState } from "@/components/ui/error-state";
import { SkeletonList } from "@/components/ui/skeleton";
import { GallerySection, Specimen } from "./specimen";

export function FeedbackSection() {
  const [retrying, setRetrying] = useState(false);
  const retry = () => {
    setRetrying(true);
    window.setTimeout(() => setRetrying(false), 1200);
  };
  return (
    <GallerySection
      id="states"
      title="States"
      description="Every screen has a designed empty, loading and error state. Errors are neutral, say exactly what to do, and offer a retry."
    >
      <div className="grid gap-6 lg:grid-cols-3">
        <Specimen label="Skeleton" note="at the result row's shape" stack className="p-0">
          <SkeletonList count={3} />
        </Specimen>
        <Specimen label="EmptyState" stack className="p-0">
          <EmptyState
            icon={MapPin}
            title="No places here yet"
            description="Search a trade in this part of the map to find businesses without a website."
          >
            <Button variant="primary" size="sm">
              Search this area
            </Button>
          </EmptyState>
        </Specimen>
        <Specimen label="EmptyState, filtered" stack className="p-0">
          <EmptyState
            icon={SearchX}
            title="No leads match"
            description="Every place here has a website, or the filters hide the rest."
          >
            <Button size="sm">Clear filters</Button>
          </EmptyState>
        </Specimen>
      </div>
      <Specimen label="ErrorState" note="with a working retry" stack>
        <ErrorState
          title="Could not load places"
          fix={<p>The API did not answer. Check that it is running, then retry.</p>}
          onRetry={retry}
          retrying={retrying}
        />
      </Specimen>
    </GallerySection>
  );
}
