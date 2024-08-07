import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Lead } from "@/lib/api/client";
import { ResultsList } from "./results-list";

const props = {
  leads: [],
  total: 0,
  running: false,
  loading: false,
  onClearFilters: () => {},
  selectedId: null,
  onOpen: () => {},
  hover: null,
  onHover: () => {},
  arrived: new Set<number>(),
};

const lead = {
  id: 3,
  name: "Desentupidora Lisboa 24h",
  presence: "social_only",
  rating: 4.6,
  review_count: 402,
  city: "Lisboa",
  score: 88,
  status: "contacted",
} as Lead;

describe("ResultsList", () => {
  it("says a finished run found nothing when the fetch worked", () => {
    render(<ResultsList {...props} />);
    expect(screen.getByText("No leads in this run.")).toBeInTheDocument();
  });

  it("shows a failed leads fetch with a retry instead of an empty run", async () => {
    const retry = vi.fn();
    render(<ResultsList {...props} error={{ message: "The API did not answer", retry }} />);
    expect(screen.queryByText("No leads in this run.")).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Could not load the leads");
    expect(screen.getByRole("alert")).toHaveTextContent("The API did not answer");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledOnce();
  });

  it("offers to clear filters that hide every lead", async () => {
    const onClearFilters = vi.fn();
    render(<ResultsList {...props} total={12} onClearFilters={onClearFilters} />);
    await userEvent.click(screen.getByRole("button", { name: "Clear filters" }));
    expect(onClearFilters).toHaveBeenCalledOnce();
  });

  it("writes a row as name, presence, rating and city, with the score and a status other than New", () => {
    render(<ResultsList {...props} leads={[lead]} total={1} />);
    const row = screen.getByRole("button", { name: /Desentupidora/ });
    expect(row).toHaveTextContent("Desentupidora Lisboa 24h");
    expect(row).toHaveTextContent("Social only");
    expect(row).toHaveTextContent("4.6 ★ (402)");
    expect(row).toHaveTextContent("Lisboa");
    expect(row).toHaveTextContent("88");
    expect(row).toHaveTextContent("Contacted");
  });

  it("marks a lead that just arrived, and the open one, and reports hover for the pin", async () => {
    const onHover = vi.fn();
    const { rerender } = render(
      <ResultsList {...props} leads={[lead]} total={1} arrived={new Set([3])} onHover={onHover} />,
    );
    const row = screen.getByRole("button", { name: /Desentupidora/ });
    expect(row).toHaveClass("arrived");
    await userEvent.hover(row);
    expect(onHover).toHaveBeenCalledWith({ id: 3, from: "list" });
    rerender(<ResultsList {...props} leads={[lead]} total={1} selectedId={3} />);
    expect(row).toHaveClass("sel");
    expect(row).toHaveAttribute("aria-current", "true");
  });
});
