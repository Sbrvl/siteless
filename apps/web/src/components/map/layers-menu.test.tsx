import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { LayersMenu } from "./layers-menu";

const saved = () =>
  JSON.parse(window.localStorage.getItem("siteless:prefs") ?? "{}") as Record<string, unknown>;

afterEach(() => window.localStorage.clear());

describe("LayersMenu", () => {
  it("opens on the current basemap and saves a new choice", async () => {
    const user = userEvent.setup();
    render(<LayersMenu />);
    await user.click(screen.getByRole("button", { name: "Layers" }));
    expect(screen.getByRole("dialog", { name: "Map layers" })).toBeInTheDocument();
    expect(screen.getByRole("radio", { name: "Default" })).toHaveFocus();
    await user.click(screen.getByRole("radio", { name: "Dark" }));
    expect(screen.getByRole("radio", { name: "Dark" })).toHaveAttribute("aria-checked", "true");
    expect(saved().basemap).toBe("dark");
  });

  it("moves between basemaps with the arrow keys", async () => {
    const user = userEvent.setup();
    render(<LayersMenu />);
    await user.click(screen.getByRole("button", { name: "Layers" }));
    await user.keyboard("{ArrowRight}");
    expect(screen.getByRole("radio", { name: "Bright" })).toHaveFocus();
    await user.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(screen.getByRole("radio", { name: "Dark" })).toHaveAttribute("aria-checked", "true");
    expect(saved().basemap).toBe("dark");
  });

  it("toggles lead density and has-site places", async () => {
    const user = userEvent.setup();
    render(<LayersMenu />);
    await user.click(screen.getByRole("button", { name: "Layers" }));
    await user.click(screen.getByRole("checkbox", { name: "Lead density" }));
    await user.click(screen.getByRole("checkbox", { name: "Show all places" }));
    expect(saved()).toMatchObject({ density: true, showAll: true });
  });

  it("closes on Escape and gives focus back to the button", async () => {
    const user = userEvent.setup();
    render(<LayersMenu />);
    const button = screen.getByRole("button", { name: "Layers" });
    await user.click(button);
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(button).toHaveFocus();
    expect(button).toHaveAttribute("aria-expanded", "false");
  });

  it("closes on a click outside", async () => {
    const user = userEvent.setup();
    render(
      <>
        <LayersMenu />
        <p>outside</p>
      </>,
    );
    await user.click(screen.getByRole("button", { name: "Layers" }));
    await user.click(screen.getByText("outside"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("offers only the basemap where there are no places to toggle", async () => {
    const user = userEvent.setup();
    render(<LayersMenu basemapOnly />);
    await user.click(screen.getByRole("button", { name: "Layers" }));
    expect(screen.getByRole("radio", { name: "Bright" })).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it("leaves out Show all places where there are no website places to add (the explorer)", async () => {
    const user = userEvent.setup();
    render(<LayersMenu allPlaces={false} />);
    await user.click(screen.getByRole("button", { name: "Layers" }));
    expect(screen.getByRole("checkbox", { name: "Lead density" })).toBeInTheDocument();
    expect(screen.queryByRole("checkbox", { name: "Show all places" })).not.toBeInTheDocument();
  });
});
