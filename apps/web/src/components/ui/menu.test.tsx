import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Download } from "lucide-react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuLabel,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from "./menu";
import { Pill } from "./pill";

function Sort({ onExport }: { onExport: () => void }) {
  const [sort, setSort] = useState("score");
  return (
    <Menu>
      <MenuTrigger asChild>
        <Pill menu>Sort</Pill>
      </MenuTrigger>
      <MenuContent>
        <MenuLabel>Sort by</MenuLabel>
        <MenuRadioGroup value={sort} onValueChange={setSort}>
          <MenuRadioItem value="score">Best match</MenuRadioItem>
          <MenuRadioItem value="rating">Rating</MenuRadioItem>
        </MenuRadioGroup>
        <MenuSeparator />
        <MenuItem icon={Download} shortcut="e" onSelect={onExport}>
          Export
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

describe("Menu", () => {
  it("opens from the keyboard and runs an item", async () => {
    const onExport = vi.fn();
    render(<Sort onExport={onExport} />);
    await userEvent.tab();
    await userEvent.keyboard("{Enter}");
    expect(screen.getByRole("menu")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("menuitem", { name: /Export/ }));
    expect(onExport).toHaveBeenCalledOnce();
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
  });

  it("checks the chosen radio item", async () => {
    render(<Sort onExport={() => {}} />);
    await userEvent.click(screen.getByRole("button", { name: "Sort" }));
    expect(screen.getByRole("menuitemradio", { name: "Best match" })).toHaveAttribute("aria-checked", "true");
    await userEvent.click(screen.getByRole("menuitemradio", { name: "Rating" }));
    await userEvent.click(screen.getByRole("button", { name: "Sort" }));
    expect(screen.getByRole("menuitemradio", { name: "Rating" })).toHaveAttribute("aria-checked", "true");
  });
});
