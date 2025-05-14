import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { renderInApp } from "@/test/render";
import { SearchCard } from "./search-card";

const box = () => screen.getByRole("searchbox", { name: "Search a trade in a place" });

describe("SearchCard", () => {
  it("splits a typed search into a trade and a place on Enter", async () => {
    const onSearch = vi.fn(() => null);
    renderInApp(<SearchCard text="" onSearch={onSearch} onDraw={vi.fn()} />);
    await userEvent.type(box(), "plombiers à Laval{Enter}");
    expect(onSearch).toHaveBeenCalledWith({ niche: "plombiers", where: "Laval" });
  });

  it("asks for a trade when the box is empty, and shows why a search cannot run", async () => {
    const onSearch = vi.fn(() => "Zoom in, or add a place.");
    renderInApp(<SearchCard text="" onSearch={onSearch} onDraw={vi.fn()} />);
    await userEvent.type(box(), "{Enter}");
    expect(onSearch).not.toHaveBeenCalled();
    expect(box()).toHaveAccessibleDescription("Type a trade, like “plumbers in Lisbon”.");
    await userEvent.type(box(), "roofers{Enter}");
    expect(box()).toHaveAccessibleDescription("Zoom in, or add a place.");
    expect(box()).toHaveFocus();
  });

  it("shows a new screen's search but keeps text the user is typing", async () => {
    const { rerender } = renderInApp(
      <SearchCard text="plumber in Montreal" onSearch={() => null} onDraw={vi.fn()} />,
    );
    expect(box()).toHaveValue("plumber in Montreal");
    rerender(<SearchCard text="landscaper in Quebec City" onSearch={() => null} onDraw={vi.fn()} />);
    expect(box()).toHaveValue("landscaper in Quebec City");
    await userEvent.clear(box());
    await userEvent.type(box(), "bak");
    rerender(<SearchCard text="plumber in Montreal" onSearch={() => null} onDraw={vi.fn()} />);
    expect(box()).toHaveValue("bak");
  });

  it("draws an area for the trade in the box, from the keyboard too", async () => {
    const onDraw = vi.fn();
    renderInApp(<SearchCard text="" onSearch={() => null} onDraw={onDraw} />);
    await userEvent.type(box(), "roofers in Laval");
    await userEvent.click(screen.getByRole("button", { name: "Draw an area" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Draw a shape" }));
    expect(onDraw).toHaveBeenCalledWith("shape", "roofers");

    screen.getByRole("button", { name: "Draw an area" }).focus();
    await userEvent.keyboard("{Enter}");
    await userEvent.keyboard("{ArrowDown}{ArrowDown}{Enter}");
    expect(onDraw).toHaveBeenLastCalledWith("view", "roofers");
  });

  it("asks for a trade before drawing", async () => {
    const onDraw = vi.fn();
    renderInApp(<SearchCard text="" onSearch={() => null} onDraw={onDraw} />);
    await userEvent.click(screen.getByRole("button", { name: "Draw an area" }));
    await userEvent.click(screen.getByRole("menuitem", { name: "Draw a circle" }));
    expect(onDraw).not.toHaveBeenCalled();
    expect(box()).toHaveAccessibleDescription(
      "Type a trade first, like “plumbers”, then draw where to search.",
    );
    expect(box()).toHaveFocus();
  });
});
