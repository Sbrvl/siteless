import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { Modal } from "./modal";

function Opener({ onClosed }: { onClosed?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Commands
      </button>
      <Modal open={open} onOpenChange={setOpen} title="Palette" onClosed={onClosed}>
        <input aria-label="Query" />
      </Modal>
    </>
  );
}

describe("Modal", () => {
  it("returns focus to the element that opened it after Escape", async () => {
    const user = userEvent.setup();
    render(<Opener />);
    await user.click(screen.getByRole("button", { name: "Commands" }));
    expect(screen.getByRole("dialog", { name: "Palette" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Commands" })).toHaveFocus();
  });

  it("runs onClosed after focus is back on the opener", async () => {
    const user = userEvent.setup();
    const focusedOnClose = vi.fn();
    render(<Opener onClosed={() => focusedOnClose(document.activeElement)} />);
    const opener = screen.getByRole("button", { name: "Commands" });
    await user.click(opener);
    await user.keyboard("{Escape}");
    await vi.waitFor(() => expect(focusedOnClose).toHaveBeenCalledWith(opener));
  });
});
