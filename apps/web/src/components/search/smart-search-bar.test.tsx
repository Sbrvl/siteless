import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { DEFAULT_FILTERS } from "@/lib/search";
import { SmartSearchBar } from "./smart-search-bar";

function setup() {
  const onSearch = vi.fn();
  render(<SmartSearchBar onSearch={onSearch} />);
  return {
    onSearch,
    user: userEvent.setup(),
    niche: screen.getByRole("textbox", { name: "Niche" }),
    where: screen.getByRole("textbox", { name: "Where" }),
  };
}

describe("SmartSearchBar", () => {
  it("submits niche, place and default filters on Enter", async () => {
    const { user, niche, where, onSearch } = setup();
    await user.type(niche, "plumbers");
    await user.type(where, "Laval{Enter}");
    expect(onSearch).toHaveBeenCalledWith({ niche: "plumbers", where: "Laval", filters: DEFAULT_FILTERS });
  });

  it("splits a pasted phrase into niche and place", async () => {
    const { user, niche, where } = setup();
    await user.click(niche);
    await user.paste("plombiers à Laval");
    expect(niche).toHaveValue("plombiers");
    expect(where).toHaveValue("Laval");
    expect(where).toHaveFocus();
  });

  it("splits a typed phrase when submitted", async () => {
    const { user, niche, onSearch } = setup();
    await user.type(niche, "dentists near Quebec City{Enter}");
    expect(onSearch).toHaveBeenCalledWith({
      niche: "dentists",
      where: "Quebec City",
      filters: DEFAULT_FILTERS,
    });
  });

  it("moves through segments with Tab", async () => {
    const { user, niche, where } = setup();
    await user.click(niche);
    await user.tab();
    expect(where).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: /filters/i })).toHaveFocus();
  });

  it("asks for a place instead of submitting without one", async () => {
    const { user, niche, where, onSearch } = setup();
    await user.type(niche, "bakeries{Enter}");
    expect(onSearch).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("Add a place");
    expect(where).toHaveFocus();
    expect(where).toHaveAttribute("aria-invalid", "true");
  });

  it("clears the error once the missing field is filled", async () => {
    const { user, niche, where } = setup();
    await user.type(niche, "bakeries{Enter}");
    expect(where).toHaveAttribute("aria-invalid", "true");
    await user.type(where, "H");
    expect(where).not.toHaveAttribute("aria-invalid");
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("focuses the checked radio when the filters open", async () => {
    const { user } = setup();
    const filters = screen.getByRole("button", { name: /filters/i });
    await user.click(filters);
    await user.click(screen.getByRole("radio", { name: "Social page only" }));
    await user.click(filters);
    await user.click(filters);
    expect(screen.getByRole("radio", { name: "Social page only" })).toHaveFocus();
  });

  it("lets the review count be emptied before typing a new one", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: /filters/i }));
    const reviews = screen.getByRole("spinbutton", { name: "Min reviews" });
    await user.clear(reviews);
    expect(reviews).toHaveValue(null);
    await user.type(reviews, "5");
    expect(reviews).toHaveValue(5);
  });

  it("applies filters from the popover", async () => {
    const { user, niche, where, onSearch } = setup();
    await user.type(niche, "roofers");
    await user.type(where, "Austin");
    await user.click(screen.getByRole("button", { name: /filters/i }));
    const dialog = screen.getByRole("dialog", { name: "Filters" });
    expect(dialog).toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "Social page only" }));
    await user.selectOptions(screen.getByRole("combobox", { name: "Min rating" }), "4");
    const reviews = screen.getByRole("spinbutton", { name: "Min reviews" });
    await user.clear(reviews);
    await user.type(reviews, "20{Enter}");
    expect(onSearch).toHaveBeenCalledWith({
      niche: "roofers",
      where: "Austin",
      filters: { presence: "social", minReviews: 20, minRating: 4 },
    });
  });

  it("closes the filters on Escape and returns focus", async () => {
    const { user } = setup();
    const filters = screen.getByRole("button", { name: /filters/i });
    await user.click(filters);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(filters).toHaveFocus();
  });
});
