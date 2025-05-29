import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { TopBar } from "./top-bar";

vi.mock("next/navigation", () => ({ usePathname: () => "/" }));
vi.mock("next-themes", () => ({ useTheme: () => ({ theme: "system", setTheme: vi.fn() }) }));

describe("TopBar", () => {
  it("names the palette button by its visible label", () => {
    render(<TopBar onOpenPalette={vi.fn()} onShowShortcuts={vi.fn()} />);
    expect(screen.getByRole("button", { name: /^Commands/ })).toBeInTheDocument();
  });

  it("announces upcoming destinations as coming soon", () => {
    render(<TopBar onOpenPalette={vi.fn()} onShowShortcuts={vi.fn()} />);
    expect(screen.getByText("Settings")).toHaveTextContent("Settings (coming soon)");
  });

  it("links to the run history", () => {
    render(<TopBar onOpenPalette={vi.fn()} onShowShortcuts={vi.fn()} />);
    expect(screen.getByRole("link", { name: "Runs" })).toHaveAttribute("href", "/runs");
  });
});
