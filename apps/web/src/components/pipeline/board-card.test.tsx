import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { makePlace } from "@/test/place";
import { CardFace } from "./board-card";

describe("CardFace", () => {
  it("names the trade as the leads table does", () => {
    render(<CardFace card={makePlace({ category: "other", city: "Laval" })} today="2026-12-21" />);
    expect(screen.getByText("Business · Laval")).toBeInTheDocument();
  });
});
