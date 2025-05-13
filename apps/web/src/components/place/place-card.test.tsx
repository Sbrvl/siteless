import { fireEvent, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "@/lib/api/client";
import { makePlace } from "@/test/place";
import { renderInApp } from "@/test/render";
import { PlaceCard } from "./place-card";

afterEach(() => vi.restoreAllMocks());

describe("PlaceCard", () => {
  it("scrolls the hero away under a compact bar, and keeps the tabs in reach", () => {
    vi.spyOn(api, "GET").mockReturnValue(new Promise(() => {}));
    const row = makePlace({ id: 4, name: "Plomberie Exemple" });
    const { container } = renderInApp(
      <PlaceCard id={4} row={row} position={{ index: 0, total: 3 }} onBack={() => {}} onStep={() => {}} />,
    );
    const bar = container.querySelector("section > div")!;
    const scroller = container.querySelector(".overflow-y-auto")!;
    expect(bar).not.toHaveAttribute("data-compact");
    // The hero is the first thing in the scroller, so scrolling moves it away.
    expect(scroller.firstElementChild).toHaveClass("h-32");
    fireEvent.scroll(scroller, { target: { scrollTop: 400 } });
    expect(bar).toHaveAttribute("data-compact");
    expect(screen.getByRole("tablist", { name: "Place details" })).toHaveClass("sticky");
    expect(screen.getByRole("button", { name: "Back to the list" })).toBeInTheDocument();
  });
});
