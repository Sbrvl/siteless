import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { RunStatusBadge } from "@/components/runs/run-status-badge";
import { PresenceBadge, ScorePill } from "./presence-badge";

describe("PresenceBadge", () => {
  it.each([
    ["none", "No website"],
    ["social_only", "Social only"],
    ["has_site", "Has website"],
  ] as const)("names %s in words, not only colour", (presence, label) => {
    const { container } = render(<PresenceBadge presence={presence} />);
    expect(screen.getByText(label)).toBeInTheDocument();
    expect(container.querySelector("svg")).not.toBeNull();
  });
});

describe("ScorePill", () => {
  it("reads as a score out of 100", () => {
    render(<ScorePill score={82} />);
    expect(screen.getByTitle("Lead score 82 of 100")).toHaveTextContent("82 of 100");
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
    ["capped", "Capped"],
  ] as const)("ends with an icon and the word %s", (status, label) => {
    const { container } = render(<RunStatusBadge status={status} />);
    expect(screen.getByText(label)).toBeInTheDocument();
    expect(container.querySelector(".live-dot")).toBeNull();
    expect(container.querySelector("svg")).not.toBeNull();
  });
});
