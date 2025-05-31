import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RunStatusBadge } from "@/components/runs/run-status-badge";
import { PresenceBadge, Score, TriageStatus } from "./presence-badge";

describe("PresenceBadge", () => {
  it.each([
    ["none", "No website", "none"],
    ["social_only", "Social only", "social"],
    ["has_site", "Has website", "site"],
  ] as const)("names %s with an icon and a word, not only colour", (presence, label, tone) => {
    const { container } = render(<PresenceBadge presence={presence} />);
    expect(screen.getByText(label)).toBeInTheDocument();
    expect(container.querySelector("svg")).not.toBeNull();
    expect(container.firstElementChild).toHaveClass("presence", tone);
  });

  it("names where a social-only lead lives", () => {
    render(<PresenceBadge presence="social_only" source="Instagram" />);
    expect(screen.getByText("Social only: Instagram")).toBeInTheDocument();
  });
});

describe("Score", () => {
  it("reads as a score out of 100, as a number only", () => {
    render(<Score score={82} />);
    expect(screen.getByTitle("Lead score 82 of 100")).toHaveTextContent("82 of 100");
  });

  it("sets strong scores heavier and lets weak ones recede", () => {
    const { rerender } = render(<Score score={70} />);
    expect(screen.getByTitle(/Lead score/)).toHaveClass("hi");
    rerender(<Score score={39} />);
    expect(screen.getByTitle(/Lead score/)).toHaveClass("lo");
  });
});

describe("TriageStatus", () => {
  it("shows the status as an icon and a word", () => {
    const { container } = render(<TriageStatus status="won" />);
    expect(screen.getByText("Won")).toBeInTheDocument();
    expect(container.querySelector("svg")).not.toBeNull();
  });
});

describe("RunStatusBadge", () => {
  it("shows the live dot while running", () => {
    const { container } = render(<RunStatusBadge status="searching" />);
    expect(screen.getByText("Searching")).toBeInTheDocument();
    expect(container.querySelector(".live-dot")).not.toBeNull();
  });

  it.each([
    ["done", "Done"],
    ["failed", "Failed"],
    ["cancelled", "Cancelled"],
    ["capped", "Stopped at limit"],
  ] as const)("ends with an icon and the words for %s", (status, label) => {
    const { container } = render(<RunStatusBadge status={status} />);
    expect(screen.getByText(label)).toBeInTheDocument();
    expect(container.querySelector(".live-dot")).toBeNull();
    expect(container.querySelector("svg")).not.toBeNull();
  });
});
