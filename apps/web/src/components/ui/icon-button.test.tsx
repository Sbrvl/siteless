import { renderInApp } from "@/test/render";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Layers } from "lucide-react";
import { createRef } from "react";
import { describe, expect, it, vi } from "vitest";
import { IconButton } from "./icon-button";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "./menu";

describe("IconButton", () => {
  it("takes its accessible name from the label", async () => {
    const onClick = vi.fn();
    renderInApp(<IconButton label="Layers" icon={Layers} onClick={onClick} />);
    await userEvent.click(screen.getByRole("button", { name: "Layers" }));
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("shows the label and its shortcut in a tooltip on keyboard focus", async () => {
    renderInApp(<IconButton label="Search" icon={Layers} shortcut="/" />);
    await userEvent.tab();
    expect(screen.getByRole("button", { name: "Search" })).toHaveFocus();
    const tooltip = await screen.findByRole("tooltip");
    expect(tooltip).toHaveTextContent("Search/");
    // Named once: the tooltip repeats the label, so it must not also describe the button.
    expect(screen.getByRole("button", { name: "Search" })).not.toHaveAttribute("aria-describedby");
    expect(screen.getByRole("button", { name: "Search" })).toHaveAttribute("aria-keyshortcuts", "/");
  });

  it("reports a toggle state through aria-pressed", () => {
    renderInApp(<IconButton label="Lead density" icon={Layers} aria-pressed />);
    expect(screen.getByRole("button", { name: "Lead density", pressed: true })).toBeInTheDocument();
  });
});

describe("IconButton as a menu trigger", () => {
  it("keeps the trigger's ref and handlers, so the menu opens and anchors", async () => {
    renderInApp(
      <Menu>
        <MenuTrigger asChild>
          <IconButton label="More actions" icon={Layers} />
        </MenuTrigger>
        <MenuContent>
          <MenuItem>Export</MenuItem>
        </MenuContent>
      </Menu>,
    );
    await userEvent.click(screen.getByRole("button", { name: "More actions" }));
    expect(screen.getByRole("menu")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "More actions", hidden: true })).toHaveAttribute(
      "aria-expanded",
      "true",
    );
  });
});

describe("IconButton refs", () => {
  it("still hands its ref to the caller through the tooltip", () => {
    const ref = createRef<HTMLButtonElement>();
    renderInApp(<IconButton ref={ref} label="Layers" icon={Layers} />);
    expect(ref.current).toBe(screen.getByRole("button", { name: "Layers" }));
  });
});
