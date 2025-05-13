import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderInApp } from "@/test/render";
import { SearchCard } from "./search-card";

const box = () => screen.getByRole("searchbox", { name: "Search a trade in a place" });

describe("SearchCard", () => {
  it("splits a typed search into a trade and a place on Enter", async () => {
    const onSearch = vi.fn(() => null);
    renderInApp(<SearchCard text="" onSearch={onSearch} />);
    await userEvent.type(box(), "plombiers à Laval{Enter}");
    expect(onSearch).toHaveBeenCalledWith({ niche: "plombiers", where: "Laval" });
  });

  it("asks for a trade when the box is empty, and shows why a search cannot run", async () => {
    const onSearch = vi.fn(() => "Zoom in, or add a place.");
    renderInApp(<SearchCard text="" onSearch={onSearch} />);
    await userEvent.type(box(), "{Enter}");
    expect(onSearch).not.toHaveBeenCalled();
    expect(box()).toHaveAccessibleDescription("Type a trade, like “plumbers in Lisbon”.");
    await userEvent.type(box(), "roofers{Enter}");
    expect(box()).toHaveAccessibleDescription("Zoom in, or add a place.");
    expect(box()).toHaveFocus();
  });

  it("shows a new screen's search but keeps text the user is typing", async () => {
    const { rerender } = renderInApp(<SearchCard text="plumber in Montreal" onSearch={() => null} />);
    expect(box()).toHaveValue("plumber in Montreal");
    rerender(<SearchCard text="landscaper in Quebec City" onSearch={() => null} />);
    expect(box()).toHaveValue("landscaper in Quebec City");
    await userEvent.clear(box());
    await userEvent.type(box(), "bak");
    rerender(<SearchCard text="plumber in Montreal" onSearch={() => null} />);
    expect(box()).toHaveValue("bak");
  });
});
