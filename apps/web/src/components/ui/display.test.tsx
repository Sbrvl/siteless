import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { Card, Panel, PanelSection } from "./card";
import { Kbd } from "./kbd";
import { PresenceLabel } from "./presence-label";
import { ringDash, ScoreRing } from "./score-ring";
import { starFills, Stars } from "./stars";
import { StatusTag } from "./status-tag";

describe("Stars", () => {
  it("rounds to the nearest half star and clamps out-of-range ratings", () => {
    expect(starFills(4.3)).toEqual(["full", "full", "full", "full", "half"]);
    expect(starFills(4.2)).toEqual(["full", "full", "full", "full", "empty"]);
    expect(starFills(4.8)).toEqual(["full", "full", "full", "full", "full"]);
    expect(starFills(-1)).toEqual(["empty", "empty", "empty", "empty", "empty"]);
    expect(starFills(9)).toEqual(Array(5).fill("full"));
  });

  it("reads as one sentence with the review count", () => {
    render(<Stars rating={4.6} reviews={1280} />);
    expect(screen.getByRole("img", { name: "Rated 4.6 out of 5, 1,280 reviews" })).toBeInTheDocument();
  });

  it("says so when a place has no rating", () => {
    render(<Stars rating={null} />);
    expect(screen.getByText("No rating")).toBeInTheDocument();
    expect(screen.queryByRole("img")).not.toBeInTheDocument();
  });
});

describe("ScoreRing", () => {
  it("draws the share of the ring that the score fills, clamped to 0–100", () => {
    expect(ringDash(50, 100)).toBe("50.00 100.00");
    expect(ringDash(140, 100)).toBe("100.00 100.00");
    expect(ringDash(-5, 100)).toBe("0.00 100.00");
  });

  it("names the score for screen readers", () => {
    render(<ScoreRing score={82.4} />);
    expect(screen.getByRole("img", { name: "Lead score 82 out of 100" })).toBeInTheDocument();
  });
});

describe("PresenceLabel", () => {
  it("marks only a missing website in the lead red", () => {
    render(
      <>
        <PresenceLabel presence="none" />
        <PresenceLabel presence="social_only" />
        <PresenceLabel presence="has_site" />
      </>,
    );
    expect(screen.getByText("No website")).toHaveClass("text-lead");
    expect(screen.getByText("Social page only")).not.toHaveClass("text-lead");
    expect(screen.getByText("Has a website")).not.toHaveClass("text-lead");
  });
});

describe("StatusTag", () => {
  it("names the stage in a neutral tag", () => {
    render(<StatusTag stage="meeting" />);
    const tag = screen.getByText("Meeting");
    expect(tag).toHaveClass("bg-surface-3", "text-fg-2");
  });
});

describe("Kbd", () => {
  it("renders a keyboard key element", () => {
    render(<Kbd>⌘K</Kbd>);
    expect(screen.getByText("⌘K").tagName).toBe("KBD");
  });
});

describe("Card and Panel", () => {
  it("gives the panel a landmark name and its sections headings", () => {
    render(
      <Panel label="Results">
        <PanelSection title="Why it's a lead">Reasons</PanelSection>
        <Card as="article" aria-label="Plomberie Rosemont">
          Place
        </Card>
      </Panel>,
    );
    expect(screen.getByRole("complementary", { name: "Results" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Why it's a lead", level: 3 })).toBeInTheDocument();
    expect(screen.getByRole("article", { name: "Plomberie Rosemont" })).toHaveClass("rounded-lg");
  });
});
