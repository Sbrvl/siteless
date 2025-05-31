import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_FILTERS } from "@/lib/search";
import { PlanError } from "./plan-error";

const message =
  "Demo mode has no recorded plan for 'astronaut' in 'Mars'. Try one of: Klempner in Berlin, " +
  "plumber in Montreal. Set LLM_API_KEY and SERPER_API_KEY to plan new searches.";
const examples = [
  { niche: "Klempner", region: "Berlin" },
  { niche: "plumber", region: "Montreal" },
];
const props = { niche: "astronaut", where: "Mars", filters: DEFAULT_FILTERS, onRetry: vi.fn() };

describe("PlanError", () => {
  it("offers demo mode's recorded searches as links instead of a list of slugs", () => {
    render(<PlanError message={message} examples={examples} {...props} />);
    const links = screen.getByRole("list", { name: "Recorded searches" });
    expect(screen.getByRole("link", { name: "Klempner in Berlin" })).toHaveAttribute(
      "href",
      "/plan?niche=Klempner&where=Berlin",
    );
    expect(links).toHaveTextContent("plumber in Montreal");
    expect(screen.queryByText(/Try one of/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).not.toBeInTheDocument();
  });

  it("shows any other reason as the API wrote it, with Try again", () => {
    render(<PlanError message="The LLM timed out." examples={[]} {...props} />);
    expect(screen.getByRole("alert")).toHaveTextContent("The LLM timed out.");
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });
});
