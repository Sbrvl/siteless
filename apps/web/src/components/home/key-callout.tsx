"use client";

import { ErrorState } from "@/components/states/error-state";
import { Button } from "@/components/ui/button";
import { useHealth } from "@/lib/api/queries";

/**
 * What stops planning, with the exact fix: the API is down, or runs are live (a Serper key is set) but
 * the planner has no model key. Demo mode needs no callout: runs replay recorded searches.
 */
export function KeyCallout() {
  const health = useHealth();
  const recheck = (
    <Button size="sm" onClick={() => health.refetch()} disabled={health.isFetching}>
      {health.isFetching ? "Checking…" : "Check again"}
    </Button>
  );
  if (health.isError) {
    return (
      <ErrorState
        title="The API is not answering"
        fix={
          <>
            <p>Plans and runs go through it. Start the stack, then check again:</p>
            <pre className="code">docker compose up</pre>
          </>
        }
      >
        {recheck}
      </ErrorState>
    );
  }
  if (health.data?.mode !== "live" || health.data.keys.llm) return null;
  return (
    <ErrorState
      title="Planner key missing"
      fix={
        <>
          <p>
            Runs are live because a Serper key is set, and plans need a model to write the search terms. Add
            the key to <span className="mono">.env</span> and restart the API:
          </p>
          <pre className="code">{"LLM_API_KEY=your-key\ndocker compose restart api"}</pre>
        </>
      }
    >
      {recheck}
      <a
        href="https://platform.openai.com/api-keys"
        target="_blank"
        rel="noreferrer noopener"
        className="text-2 text-fg-2"
      >
        Get a key
      </a>
    </ErrorState>
  );
}
