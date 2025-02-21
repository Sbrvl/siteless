import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MapLegend } from "./map-legend";

const legend = () => screen.queryByRole("group", { name: "Map legend" });

describe("MapLegend", () => {
  it("explains the two lead pins", () => {
    render(<MapLegend pins areas={false} showAll={false} density={false} />);
    expect(legend()).toHaveTextContent("No website");
    expect(legend()).toHaveTextContent("Social only");
    expect(legend()).not.toHaveTextContent("Has a website");
  });

  it("adds the grey dot and the density shading when they are on", () => {
    render(<MapLegend pins areas={false} showAll density />);
    expect(legend()).toHaveTextContent("Has a website");
    expect(legend()).toHaveTextContent("Lead density");
  });

  it("names the search areas on a plan", () => {
    render(<MapLegend pins={false} areas showAll={false} density={false} />);
    expect(legend()).toHaveTextContent("Search area");
    expect(legend()).not.toHaveTextContent("No website");
  });

  it("is absent when nothing is drawn", () => {
    render(<MapLegend pins={false} areas={false} showAll density />);
    expect(legend()).toBeNull();
  });
});
