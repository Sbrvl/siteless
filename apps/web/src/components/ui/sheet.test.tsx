import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { Sheet } from "./sheet";

const region = () => screen.getByRole("region", { name: "Results" });
const handle = () => screen.getByRole("button", { name: /^Results: .* Resize$/ });

describe("Sheet", () => {
  it("is a named region whose handle says how open it is", () => {
    render(<Sheet label="Results">List</Sheet>);
    expect(region()).toHaveAttribute("data-snap", "half");
    expect(handle()).toHaveAccessibleName("Results: half height. Resize");
  });

  it("steps between snaps with the arrow keys and stops at the ends", async () => {
    const onSnapChange = vi.fn();
    render(
      <Sheet label="Results" onSnapChange={onSnapChange}>
        List
      </Sheet>,
    );
    handle().focus();
    await userEvent.keyboard("{ArrowUp}");
    expect(region()).toHaveAttribute("data-snap", "full");
    await userEvent.keyboard("{ArrowUp}");
    expect(region()).toHaveAttribute("data-snap", "full");
    await userEvent.keyboard("{ArrowDown}{ArrowDown}");
    expect(region()).toHaveAttribute("data-snap", "peek");
    expect(onSnapChange).toHaveBeenLastCalledWith("peek");
  });

  it("cycles peek, half, full on a tap of the handle", async () => {
    render(
      <Sheet label="Results" defaultSnap="peek">
        List
      </Sheet>,
    );
    await userEvent.click(handle());
    expect(region()).toHaveAttribute("data-snap", "half");
    await userEvent.click(handle());
    await userEvent.click(handle());
    expect(region()).toHaveAttribute("data-snap", "peek");
  });

  it("follows a controlled snap", () => {
    const { rerender } = render(
      <Sheet label="Results" snap="peek">
        List
      </Sheet>,
    );
    expect(region()).toHaveAttribute("data-snap", "peek");
    rerender(
      <Sheet label="Results" snap="full">
        List
      </Sheet>,
    );
    expect(region()).toHaveAttribute("data-snap", "full");
  });

  it("snaps up after a quick upward drag of the handle", () => {
    render(
      <Sheet label="Results" defaultSnap="peek">
        List
      </Sheet>,
    );
    const grip = handle().parentElement as HTMLElement;
    fireEvent.pointerDown(grip, { pointerId: 1, clientY: 700, timeStamp: 0 });
    fireEvent.pointerMove(grip, { pointerId: 1, clientY: 600, timeStamp: 50 });
    fireEvent.pointerUp(grip, { pointerId: 1, clientY: 600, timeStamp: 60 });
    expect(region()).toHaveAttribute("data-snap", "half");
  });

  it("still answers Enter on the handle after a drag", async () => {
    render(
      <Sheet label="Results" defaultSnap="peek">
        List
      </Sheet>,
    );
    const grip = handle().parentElement as HTMLElement;
    fireEvent.pointerDown(grip, { pointerId: 1, clientY: 700, timeStamp: 0 });
    fireEvent.pointerMove(grip, { pointerId: 1, clientY: 600, timeStamp: 50 });
    fireEvent.pointerUp(grip, { pointerId: 1, clientY: 600, timeStamp: 60 });
    expect(region()).toHaveAttribute("data-snap", "half");
    await new Promise((resolve) => setTimeout(resolve, 0));
    handle().focus();
    await userEvent.keyboard("{Enter}");
    expect(region()).toHaveAttribute("data-snap", "full");
  });
});
