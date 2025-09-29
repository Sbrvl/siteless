import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { BulkBar } from "./bulk-bar";

const props = { ids: [1, 2], onStatus: vi.fn(), onAddToCrm: vi.fn(), onExport: vi.fn(), onClear: vi.fn() };

describe("BulkBar", () => {
  it("shows the export as busy and takes no click while it is prepared", () => {
    const { rerender } = render(<BulkBar {...props} />);
    expect(screen.getByRole("button", { name: "Export" })).toBeEnabled();
    rerender(<BulkBar {...props} exporting />);
    const busy = screen.getByRole("button", { name: "Exporting…" });
    expect(busy).toBeDisabled();
    expect(busy).toHaveAttribute("aria-busy", "true");
  });
});
