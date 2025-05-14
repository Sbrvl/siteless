import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DrawHint } from "./draw-hint";

const props = { corners: 0, onFinish: vi.fn(), onUndo: vi.fn(), onCancel: vi.fn() };

describe("DrawHint", () => {
  it("takes focus while drawing and gives it back to the Draw button after", () => {
    render(<button data-draw-trigger>Draw an area</button>);
    const { unmount } = render(<DrawHint tool="shape" {...props} />);
    expect(screen.getByRole("group", { name: "Drawing an area" })).toHaveFocus();
    unmount();
    expect(screen.getByRole("button", { name: "Draw an area" })).toHaveFocus();
  });

  it("offers Finish only once a shape has three corners", () => {
    const { rerender } = render(<DrawHint tool="shape" {...props} corners={2} />);
    expect(screen.getByRole("button", { name: "Finish" })).toBeDisabled();
    rerender(<DrawHint tool="shape" {...props} corners={3} />);
    expect(screen.getByRole("button", { name: "Finish" })).toBeEnabled();
    rerender(<DrawHint tool="circle" {...props} />);
    expect(screen.queryByRole("button", { name: "Finish" })).toBeNull();
    expect(screen.getByRole("button", { name: "Cancel" })).toBeEnabled();
  });
});
