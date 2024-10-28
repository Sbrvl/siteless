import { renderInApp } from "@/test/render";
import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it } from "vitest";
import { Drawer } from "./drawer";

function Runs() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Runs
      </button>
      <Drawer open={open} onOpenChange={setOpen} title="Runs" description="Every search you ran">
        <button type="button">Open run</button>
      </Drawer>
    </>
  );
}

describe("Drawer", () => {
  it("is a named, described modal dialog that closes with Esc and returns focus", async () => {
    renderInApp(<Runs />);
    const opener = screen.getByRole("button", { name: "Runs" });
    await userEvent.click(opener);
    const dialog = screen.getByRole("dialog", { name: "Runs" });
    expect(dialog).toHaveAccessibleDescription("Every search you ran");
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });

  it("closes from its Close button", async () => {
    renderInApp(<Runs />);
    await userEvent.click(screen.getByRole("button", { name: "Runs" }));
    await userEvent.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
