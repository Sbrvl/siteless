import { act, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Run } from "@/lib/api/client";
import { INITIAL_PROGRESS, type RunProgress } from "@/lib/api/run-events";
import { ProgressCard, RunningSearch } from "./progress-card";
import type { useRunResults } from "./use-run-results";

const START = Date.parse("2026-12-19T20:49:18Z");
const searching = (at: number): RunProgress => ({
  ...INITIAL_PROGRESS,
  connection: "open",
  current: { term: "plombier", city: "Paris", source: "osm", at },
});

function card(progress: RunProgress, found = 0) {
  return (
    <ProgressCard
      where="Paris"
      done={progress.done}
      total={18}
      found={found}
      queuedAt={START}
      progress={progress}
      cancelling={false}
      onCancel={() => {}}
    />
  );
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(START);
});
afterEach(() => vi.useRealTimers());

describe("ProgressCard", () => {
  it("shows the search in flight, an elapsed timer that ticks and an indeterminate bar", () => {
    render(card(searching(START)));
    expect(screen.getByText("plombier · Paris")).toBeInTheDocument();
    expect(screen.getByText("0:00")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(42_000));
    expect(screen.getByText("0:42")).toBeInTheDocument();
    expect(screen.getByTestId("in-flight")).toBeInTheDocument();
  });

  it("stops the moving bar while live updates are lost", () => {
    const { rerender } = render(card({ ...searching(START), connection: "reconnecting" }));
    expect(screen.getByText(/^Connection lost/, { selector: "p:not([role])" })).toBeInTheDocument();
    expect(screen.queryByTestId("in-flight")).not.toBeInTheDocument();
    rerender(card({ ...searching(START), connection: "offline" }));
    expect(screen.queryByTestId("in-flight")).not.toBeInTheDocument();
  });

  it("explains a slow first free search, then counts places as they land", () => {
    const { rerender } = render(card(searching(START)));
    expect(screen.queryByText(/can take up to a minute/)).not.toBeInTheDocument();
    act(() => vi.advanceTimersByTime(12_000));
    expect(screen.getByText(/can take up to a minute/)).toBeInTheDocument();
    rerender(card({ ...searching(START + 50_000), done: 1 }, 31));
    expect(screen.getByText("31 places found so far")).toBeInTheDocument();
    expect(screen.queryByText(/can take up to a minute/)).not.toBeInTheDocument();
  });

  it("announces politely, at most every ten seconds", () => {
    const { rerender } = render(card(searching(START)));
    const live = screen.getByRole("status");
    expect(live).toHaveAttribute("aria-live", "polite");
    expect(live).toHaveTextContent("Searching plombier · Paris. No places found yet");
    rerender(card({ ...searching(START), done: 1 }, 4));
    act(() => vi.advanceTimersByTime(0));
    expect(live).toHaveTextContent("4 places found so far");
    rerender(card({ ...searching(START), done: 2 }, 9));
    act(() => vi.advanceTimersByTime(9_000));
    expect(live).toHaveTextContent("4 places found so far");
    act(() => vi.advanceTimersByTime(1_000));
    expect(live).toHaveTextContent("9 places found so far");
  });
});

describe("RunningSearch", () => {
  it("counts from when the search was queued, so a later fetch with started_at does not jump the timer", () => {
    const queued = new Date(START - 5_000).toISOString();
    const results = (run: Partial<Run>) =>
      ({
        run: {
          data: {
            region: "Paris",
            status: "running",
            estimate: { queries: 18 },
            cancel_requested: false,
            created_at: queued,
            ...run,
          },
        },
        leads: { data: [] },
        progress: searching(START),
        cancel: { isPending: false, mutate: () => {} },
      }) as unknown as ReturnType<typeof useRunResults>;
    const { rerender } = render(<RunningSearch results={results({ started_at: null })} />);
    expect(screen.getByText("0:05")).toBeInTheDocument();
    rerender(<RunningSearch results={results({ started_at: new Date(START).toISOString() })} />);
    expect(screen.getByText("0:05")).toBeInTheDocument();
  });
});
