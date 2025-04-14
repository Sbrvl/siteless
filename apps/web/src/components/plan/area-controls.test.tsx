import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderInApp } from "@/test/render";
import { AreaControls, radiusSteps } from "./area-controls";

const area = { lat: 45.5, lng: -73.6, radius_km: 7.3 };

describe("AreaControls", () => {
  it("offers round radii and keeps a drawn radius among them", () => {
    expect(radiusSteps(10).map((step) => step.label)).toEqual([
      "1 km",
      "2 km",
      "5 km",
      "10 km",
      "25 km",
      "50 km",
    ]);
    expect(radiusSteps(7.3).map((step) => step.value)).toContain("7.3");
  });

  it("changes a circle's radius with the arrow keys", async () => {
    const onRadius = vi.fn();
    renderInApp(
      <AreaControls area={area} shape={null} onRadius={onRadius} onRedraw={vi.fn()} onClear={vi.fn()} />,
    );
    const current = screen.getByRole("radio", { name: "7.3 km" });
    expect(current).toHaveAttribute("aria-checked", "true");
    current.focus();
    await userEvent.keyboard("{ArrowRight}");
    expect(onRadius).toHaveBeenCalledWith(10);
  });

  it("says a shape searches the circle around it, and redraws or clears", async () => {
    const onRedraw = vi.fn();
    const onClear = vi.fn();
    const shape = [
      { lat: 45.5, lng: -73.7 },
      { lat: 45.5, lng: -73.5 },
      { lat: 45.6, lng: -73.6 },
    ];
    renderInApp(
      <AreaControls area={area} shape={shape} onRadius={vi.fn()} onRedraw={onRedraw} onClear={onClear} />,
    );
    expect(screen.queryByRole("radiogroup", { name: "Radius" })).toBeNull();
    expect(screen.getByText(/7.3 km circle around the shape/)).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Redraw" }));
    await userEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(onRedraw).toHaveBeenCalled();
    expect(onClear).toHaveBeenCalled();
  });
});
