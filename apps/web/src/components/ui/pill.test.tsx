import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Star, Wrench } from "lucide-react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Chip } from "./chip";
import { Pill } from "./pill";

function Toggle() {
  const [on, setOn] = useState(false);
  return (
    <Pill icon={Star} pressed={on} onPressedChange={setOn}>
      4.0+
    </Pill>
  );
}

describe("Pill", () => {
  it("toggles aria-pressed with the mouse and the keyboard", async () => {
    render(<Toggle />);
    const pill = screen.getByRole("button", { name: "4.0+" });
    expect(pill).toHaveAttribute("aria-pressed", "false");
    await userEvent.click(pill);
    expect(pill).toHaveAttribute("aria-pressed", "true");
    expect(pill).toHaveClass("bg-action-soft");
    pill.focus();
    await userEvent.keyboard(" ");
    expect(pill).toHaveAttribute("aria-pressed", "false");
  });

  it("is a plain button with no pressed state when used as a menu trigger", async () => {
    const onClick = vi.fn();
    render(
      <Pill menu onClick={onClick}>
        Best match
      </Pill>,
    );
    const pill = screen.getByRole("button", { name: "Best match" });
    expect(pill).not.toHaveAttribute("aria-pressed");
    await userEvent.click(pill);
    expect(onClick).toHaveBeenCalledOnce();
  });
});

describe("Chip", () => {
  it("is a toggle button named by its trade", async () => {
    const onClick = vi.fn();
    render(
      <Chip icon={Wrench} pressed onClick={onClick}>
        Plumbers
      </Chip>,
    );
    const chip = screen.getByRole("button", { name: "Plumbers", pressed: true });
    await userEvent.click(chip);
    expect(onClick).toHaveBeenCalledOnce();
  });
});
