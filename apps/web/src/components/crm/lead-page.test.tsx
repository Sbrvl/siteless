import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { makePlace } from "@/test/place";
import { PlaceFacts } from "./lead-page";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));

describe("PlaceFacts", () => {
  it("never puts a separator first, so a wrapped line does not start with a dot", () => {
    render(
      <PlaceFacts place={makePlace({ category: "plumber", city: "Laval", rating: 4.2, review_count: 10 })} />,
    );
    const items = [...screen.getByText(/Plumber/).parentElement!.children];
    expect(items.map((item) => item.textContent?.trim())).toEqual(["4.2(10) ·", "Plumber ·", "Laval"]);
  });
});
