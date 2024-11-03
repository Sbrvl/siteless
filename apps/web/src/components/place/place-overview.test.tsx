import { screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { makeLead } from "@/test/lead";
import { renderInApp } from "@/test/render";
import { describeEntry } from "./activity-tab";
import { PlaceOverview } from "./place-overview";

describe("PlaceOverview", () => {
  it("offers a call, says there is no website in red, and explains the lead", () => {
    renderInApp(
      <PlaceOverview
        place={makeLead({ reasons: ["No real website, the strongest sign the business needs one."] })}
        onSave={vi.fn()}
      />,
    );
    expect(screen.getByRole("link", { name: "Call" })).toHaveAttribute("href", "tel:+14505550100");
    expect(screen.getByText("No website listed")).toHaveClass("text-lead");
    expect(screen.getByRole("img", { name: "Lead score 50 out of 100" })).toBeInTheDocument();
    expect(screen.getByText(/strongest sign/)).toBeInTheDocument();
    expect(screen.getByText("OpenStreetMap")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "OSM" })).toHaveAttribute(
      "href",
      expect.stringContaining("openstreetmap.org"),
    );
  });

  it("names a social page and disables Call without a phone", () => {
    renderInApp(
      <PlaceOverview
        place={makeLead({
          presence: "social_only",
          website: "https://www.instagram.com/plomberie.test",
          phone: null,
          phone_e164: null,
          phone_display: null,
          maps_url: "https://maps.google.com/?cid=1",
        })}
        onSave={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: "Call" })).toBeDisabled();
    expect(screen.getByText("Instagram: instagram.com/plomberie.test")).toBeInTheDocument();
    expect(screen.getByText("Google Maps listing")).toBeInTheDocument();
  });
});

describe("describeEntry", () => {
  const base = { id: 1, place_id: 1, created_at: "2026-12-19T12:00:00Z" };
  it("says what happened in plain words", () => {
    expect(describeEntry({ ...base, kind: "status", detail: { previous: "new", status: "contacted" } })).toBe(
      "Stage New → Contacted",
    );
    expect(describeEntry({ ...base, kind: "call", detail: { outcome: "no_answer", note: "" } })).toBe(
      "Call: No answer",
    );
    expect(
      describeEntry({ ...base, kind: "list", detail: { action: "added", list_id: 2, list_name: "To call" } }),
    ).toBe("Saved to To call");
  });
});
