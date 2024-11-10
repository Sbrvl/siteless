import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Toaster } from "@/components/shell/toaster";
import { dismissToast, showToast } from "@/lib/toast";
import { Toast } from "./toast";

afterEach(() => act(dismissToast));

describe("Toast", () => {
  it("runs its action and can be dismissed", async () => {
    const onAction = vi.fn();
    const onDismiss = vi.fn();
    render(<Toast message="Marked contacted" action={{ label: "Undo", onAction }} onDismiss={onDismiss} />);
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    await userEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(onAction).toHaveBeenCalledOnce();
    expect(onDismiss).toHaveBeenCalledOnce();
  });
});

describe("Toaster", () => {
  it("announces the toast in a polite live region, and Undo runs once and closes it", async () => {
    const undo = vi.fn();
    render(<Toaster />);
    act(() => showToast({ message: "Moved to Won", action: { label: "Undo", run: undo } }));
    const region = screen.getByRole("status");
    expect(region).toHaveAttribute("aria-live", "polite");
    expect(region).toHaveTextContent("Moved to Won");
    await userEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(undo).toHaveBeenCalledOnce();
    expect(region).toBeEmptyDOMElement();
  });
});
