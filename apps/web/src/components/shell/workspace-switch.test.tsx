import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { WorkspaceSwitch } from "./workspace-switch";

vi.mock("next/navigation", () => ({ usePathname: () => "/crm/leads" }));

describe("WorkspaceSwitch", () => {
  it("marks the current workspace and announces no wrong key chord for the g sequences", () => {
    render(<WorkspaceSwitch />);
    expect(screen.getByRole("link", { name: "CRM" })).toHaveAttribute("aria-current", "page");
    for (const link of screen.getAllByRole("link")) expect(link).not.toHaveAttribute("aria-keyshortcuts");
  });
});
