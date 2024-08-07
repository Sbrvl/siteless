import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_LEAD_FILTERS, filterLeads } from "@/lib/leads";
import { makeLead } from "@/test/lead";
import { FacetRail } from "./facet-rail";

describe("FacetRail", () => {
  it("counts the at-least notes over the leads the other filters show, not every lead in the run", () => {
    const leads = [
      makeLead({ id: 1, score: 80 }),
      makeLead({ id: 2, score: 60, status: "won" }),
      makeLead({ id: 3, score: 90, presence: "has_site" }),
    ];
    const filters = { ...DEFAULT_LEAD_FILTERS, statuses: ["new" as const] };
    const shown = filterLeads(leads, filters).length;
    render(<FacetRail leads={leads} filters={filters} onChange={vi.fn()} shown={shown} />);
    expect(screen.getByText("1 leads score 0 or more")).toBeInTheDocument();
    expect(screen.getByText("1 leads rated 0 or more")).toBeInTheDocument();
    expect(screen.getByText("1 leads with 0 or more reviews")).toBeInTheDocument();
  });
});
