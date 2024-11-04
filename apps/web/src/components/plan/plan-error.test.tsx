import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderInApp } from "@/test/render";
import { PlanError } from "./plan-error";

const message =
  "Demo mode has no recorded plan for 'astronaut' in 'Mars'. Try one of: Klempner in Berlin, " +
  "plumber in Montreal. Set LLM_API_KEY and SERPER_API_KEY to plan new searches.";
const examples = [
  { niche: "Klempner", region: "Berlin" },
  { niche: "plumber", region: "Montreal" },
];

describe("PlanError", () => {
  it("offers demo mode's recorded searches as links, with no Retry", () => {
    renderInApp(<PlanError message={message} examples={examples} onRetry={vi.fn()} />);
    expect(screen.getByRole("link", { name: "Klempner in Berlin" })).toHaveAttribute(
      "href",
      "/?niche=Klempner&where=Berlin",
    );
    expect(screen.getByRole("list", { name: "Recorded searches" })).toHaveTextContent("plumber in Montreal");
    expect(screen.queryByText(/Try one of/)).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry" })).not.toBeInTheDocument();
  });

  it("shows any other reason as the API wrote it, with Retry", () => {
    renderInApp(<PlanError message="The LLM timed out." examples={[]} onRetry={vi.fn()} />);
    expect(screen.getByRole("alert")).toHaveTextContent("The LLM timed out.");
    expect(screen.getByRole("button", { name: "Retry" })).toBeInTheDocument();
  });
});
