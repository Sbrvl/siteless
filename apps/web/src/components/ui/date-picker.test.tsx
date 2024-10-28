import { renderInApp } from "@/test/render";
import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import type { IsoDate } from "./calendar";
import { DatePicker } from "./date-picker";

const TODAY = "2026-12-19";

function FollowUp({
  initial = null,
  onChange,
}: {
  initial?: IsoDate | null;
  onChange?: (date: IsoDate | null) => void;
}) {
  const [value, setValue] = useState<IsoDate | null>(initial);
  return (
    <DatePicker
      label="Follow-up"
      today={TODAY}
      value={value}
      onChange={(date) => {
        setValue(date);
        onChange?.(date);
      }}
    />
  );
}

const trigger = () => screen.getByRole("button", { name: /^Follow-up:/ });

describe("DatePicker", () => {
  it("names the trigger with its label and the chosen date", () => {
    renderInApp(<FollowUp initial="2026-12-22" />);
    expect(trigger()).toHaveAccessibleName("Follow-up: Tue, Dec 22");
  });

  it("sets a quick pick and closes", async () => {
    const onChange = vi.fn();
    renderInApp(<FollowUp onChange={onChange} />);
    await userEvent.click(trigger());
    await userEvent.click(screen.getByRole("button", { name: /In 3 days/ }));
    expect(onChange).toHaveBeenCalledWith("2026-12-22");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(trigger()).toHaveAccessibleName("Follow-up: Tue, Dec 22");
  });

  it("walks the calendar with the keyboard and picks with Enter", async () => {
    const onChange = vi.fn();
    renderInApp(<FollowUp onChange={onChange} />);
    await userEvent.click(trigger());
    const dialog = screen.getByRole("dialog", { name: "Choose follow-up date" });
    const grid = within(dialog).getByRole("grid", { name: "December 2026" });
    const today = within(grid).getByRole("button", { name: "Saturday, December 19, 2026" });
    expect(today).toHaveAttribute("aria-current", "date");
    today.focus();
    await userEvent.keyboard("{ArrowDown}{ArrowRight}");
    expect(within(dialog).getByRole("button", { name: "Sunday, December 27, 2026" })).toHaveFocus();
    await userEvent.keyboard("{PageDown}");
    expect(within(dialog).getByRole("grid", { name: "January 2027" })).toBeInTheDocument();
    expect(within(dialog).getByRole("button", { name: "Wednesday, January 27, 2027" })).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(onChange).toHaveBeenCalledWith("2027-01-27");
  });

  it("will not pick a day in the past", async () => {
    const onChange = vi.fn();
    renderInApp(<FollowUp onChange={onChange} />);
    await userEvent.click(trigger());
    const past = screen.getByRole("button", { name: "Friday, December 18, 2026" });
    expect(past).toHaveAttribute("aria-disabled", "true");
    await userEvent.click(past);
    expect(onChange).not.toHaveBeenCalled();
  });

  it("clears a date", async () => {
    const onChange = vi.fn();
    renderInApp(<FollowUp initial="2026-12-22" onChange={onChange} />);
    await userEvent.click(trigger());
    await userEvent.click(screen.getByRole("button", { name: "Clear date" }));
    expect(onChange).toHaveBeenCalledWith(null);
    expect(trigger()).toHaveAccessibleName("Follow-up: Pick a date");
  });
});
