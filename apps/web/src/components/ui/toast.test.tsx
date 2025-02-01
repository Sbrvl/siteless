import { act, fireEvent, render, screen } from "@testing-library/react";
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

  it("holds the toast while the pointer is on it and counts down again after", () => {
    vi.useFakeTimers();
    try {
      render(<Toaster />);
      act(() => showToast({ message: "Saved", action: { label: "Undo", run: () => {} } }, 6000));
      const region = screen.getByRole("status");
      act(() => vi.advanceTimersByTime(2000));
      fireEvent.pointerEnter(region);
      act(() => vi.advanceTimersByTime(30_000));
      expect(region).toHaveTextContent("Saved");
      fireEvent.pointerLeave(region);
      act(() => vi.advanceTimersByTime(3900));
      expect(region).toHaveTextContent("Saved");
      act(() => vi.advanceTimersByTime(200));
      expect(region).toBeEmptyDOMElement();
    } finally {
      vi.useRealTimers();
    }
  });

  it("holds the toast while focus is in it, and gives focus back when it closes", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
      render(
        <>
          <button type="button">Contacted</button>
          <Toaster />
        </>,
      );
      const opener = screen.getByRole("button", { name: "Contacted" });
      opener.focus();
      act(() => showToast({ message: "Moved", action: { label: "Undo", run: () => {} } }, 6000));
      await user.tab();
      expect(screen.getByRole("button", { name: "Undo" })).toHaveFocus();
      act(() => vi.advanceTimersByTime(30_000));
      expect(screen.getByRole("status")).toHaveTextContent("Moved");
      await user.keyboard("{Enter}");
      expect(screen.getByRole("status")).toBeEmptyDOMElement();
      expect(opener).toHaveFocus();
    } finally {
      vi.useRealTimers();
    }
  });

  it("draws its focus ring in the on-ink colour, not the action blue", () => {
    render(<Toast message="Saved" action={{ label: "Undo", onAction: () => {} }} onDismiss={() => {}} />);
    for (const name of ["Undo", "Dismiss"]) {
      const button = screen.getByRole("button", { name });
      expect(button).toHaveClass("focus-visible:outline-action-on-ink");
      expect(button).not.toHaveClass("focus-visible:outline-focus");
    }
  });
});
