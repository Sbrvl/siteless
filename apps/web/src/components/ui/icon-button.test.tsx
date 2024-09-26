import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Layers } from "lucide-react";
import { describe, expect, it, vi } from "vitest";
import { IconButton } from "./icon-button";

describe("IconButton", () => {
  it("takes its accessible name from the label", async () => {
    const onClick = vi.fn();
    render(<IconButton label="Layers" icon={Layers} onClick={onClick} />);
    await userEvent.click(screen.getByRole("button", { name: "Layers" }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("shows the label and its shortcut in a tooltip on keyboard focus", async () => {
    render(<IconButton label="Search" icon={Layers} shortcut="/" />);
    await userEvent.tab();
    expect(screen.getByRole("button", { name: "Search" })).toHaveFocus();
    const tooltip = await screen.findByRole("tooltip");
    expect(tooltip).toHaveTextContent("Search/");
  });

  it("reports a toggle state through aria-pressed", () => {
    render(<IconButton label="Lead density" icon={Layers} aria-pressed />);
    expect(screen.getByRole("button", { name: "Lead density", pressed: true })).toBeInTheDocument();
  });
});
