"use client";

import { useState } from "react";
import type { SearchRequest } from "@/lib/search";
import { SmartSearchBar } from "./smart-search-bar";

/** The search bar with its onSearch payload printed underneath, for review on /styleguide. */
export function SearchBarDemo() {
  const [last, setLast] = useState<SearchRequest | null>(null);
  return (
    <div className="flex flex-col gap-2">
      <SmartSearchBar onSearch={setLast} />
      <output className="font-mono text-small text-muted">
        {last ? JSON.stringify(last) : "Submit to see the onSearch payload."}
      </output>
    </div>
  );
}
