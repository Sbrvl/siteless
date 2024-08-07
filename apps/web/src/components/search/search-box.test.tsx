import { act, fireEvent, render, screen } from "@testing-library/react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { SearchBox } from "./search-box";

function setup(props: Partial<Parameters<typeof SearchBox>[0]> = {}) {
  const onSearch = vi.fn();
  render(<SearchBox onSearch={onSearch} {...props} />);
  return {
    onSearch,
    user: userEvent.setup(),
    niche: screen.getByRole("textbox", { name: "Trade" }),
    where: screen.getByRole("textbox", { name: "Place" }),
  };
}

describe("SearchBox", () => {
  it("plans the trade and place on Enter", async () => {
    const { user, niche, where, onSearch } = setup();
    await user.type(niche, "plumbers");
    await user.type(where, "Lisbon{Enter}");
    expect(onSearch).toHaveBeenCalledWith({ niche: "plumbers", where: "Lisbon" });
  });

  it("splits a pasted phrase into trade and place", async () => {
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
    expect(onSearch).toHaveBeenCalledWith({ niche: "dentists", where: "Quebec City" });
  });

  it("moves from Trade to Place to Plan with Tab", async () => {
    const { user, niche, where } = setup();
    await user.click(niche);
    await user.tab();
    expect(where).toHaveFocus();
    await user.tab();
    expect(screen.getByRole("button", { name: "Plan" })).toHaveFocus();
  });

  it("asks for a place instead of submitting without one", async () => {
    const { user, niche, where, onSearch } = setup();
    await user.type(niche, "bakeries{Enter}");
    expect(onSearch).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("Add a place");
    expect(where).toHaveFocus();
    expect(where).toHaveAttribute("aria-invalid", "true");
  });

  it("asks for a trade when only a place is filled", async () => {
    const { user, niche, where, onSearch } = setup();
    await user.type(where, "Lisbon{Enter}");
    expect(onSearch).not.toHaveBeenCalled();
    expect(screen.getByRole("status")).toHaveTextContent("Add a trade");
    expect(niche).toHaveFocus();
  });

  it("clears the error once the missing field is filled", async () => {
    const { user, niche, where } = setup();
    await user.type(niche, "bakeries{Enter}");
    expect(where).toHaveAttribute("aria-invalid", "true");
    await user.type(where, "H");
    expect(where).not.toHaveAttribute("aria-invalid");
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
  });

  it("starts filled when the plan pane shows the search it planned", () => {
    const { niche, where } = setup({ initialNiche: "dentists", initialWhere: "Lyon, France" });
    expect(niche).toHaveValue("dentists");
    expect(where).toHaveValue("Lyon, France");
  });

  it("does not plan twice while a plan is being made", async () => {
    const { user, niche, where, onSearch } = setup({ busy: true });
    await user.type(niche, "electricians");
    await user.type(where, "Austin{Enter}");
    expect(onSearch).not.toHaveBeenCalled();
  });

  it("keeps a search typed before the page hydrated", async () => {
    const onSearch = vi.fn();
    const container = document.createElement("div");
    container.innerHTML = renderToString(<SearchBox onSearch={onSearch} />);
    document.body.append(container);
    const niche = container.querySelector<HTMLInputElement>('input[name="niche"]')!;
    niche.value = "plumber in Montreal";

    await act(async () => {
      hydrateRoot(container, <SearchBox onSearch={onSearch} />);
    });
    fireEvent.submit(niche.form!);

    expect(onSearch).toHaveBeenCalledWith({ niche: "plumber", where: "Montreal" });
    container.remove();
  });
});
