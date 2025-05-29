import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_LEAD_FILTERS } from "@/lib/leads";
import { LeadList } from "./lead-list";

const props = {
  leads: [],
  total: 0,
  running: false,
  loading: false,
  filters: DEFAULT_LEAD_FILTERS,
  onFiltersChange: () => {},
  selectedId: null,
  onSelect: () => {},
  hover: null,
  onHover: () => {},
};

describe("LeadList", () => {
  it("says a finished run found nothing when the fetch worked", () => {
    render(<LeadList {...props} />);
    expect(screen.getByText("No leads in this run.")).toBeInTheDocument();
  });

  it("shows filters carried over from the search, even values outside the usual choices", () => {
    render(<LeadList {...props} filters={{ ...DEFAULT_LEAD_FILTERS, presence: "none", minReviews: 7 }} />);
    expect(screen.getByRole("combobox", { name: "Presence" })).toHaveValue("none");
    expect(screen.getByRole("combobox", { name: "Reviews" })).toHaveDisplayValue("7+");
  });

  it("shows a failed leads fetch with a retry instead of an empty run", async () => {
    const retry = vi.fn();
    render(<LeadList {...props} error={{ message: "The API did not answer", retry }} />);
    expect(screen.queryByText("No leads in this run.")).not.toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Could not load the leads");
    expect(screen.getByRole("alert")).toHaveTextContent("The API did not answer");
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(retry).toHaveBeenCalledOnce();
  });
});
