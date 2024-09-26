import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Search } from "lucide-react";
import { describe, expect, it, vi } from "vitest";
import { Button } from "./button";

describe("Button", () => {
  it("is a named button that runs its action and defaults to type=button", async () => {
    const onClick = vi.fn();
    render(
      <Button icon={Search} onClick={onClick}>
        Search
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Search" });
    expect(button).toHaveAttribute("type", "button");
    await userEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it("is disabled and busy while loading, so a second click cannot fire", async () => {
    const onClick = vi.fn();
    render(
      <Button loading onClick={onClick}>
        Save
      </Button>,
    );
    const button = screen.getByRole("button", { name: "Save" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("fills only the primary variant with the action colour", () => {
    render(
      <>
        <Button variant="primary">Start</Button>
        <Button>Export</Button>
        <Button variant="quiet">Cancel</Button>
      </>,
    );
    expect(screen.getByRole("button", { name: "Start" })).toHaveClass("bg-action");
    expect(screen.getByRole("button", { name: "Export" })).toHaveClass("text-action");
    expect(screen.getByRole("button", { name: "Export" })).not.toHaveClass("bg-action");
    expect(screen.getByRole("button", { name: "Cancel" })).toHaveClass("text-fg-2");
  });
});
