import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { makeLead } from "@/test/lead";
import { LeadTable } from "./lead-table";

const [a, b, c, d] = ["Alpha", "Bravo", "Charlie", "Delta"].map((name, i) => makeLead({ id: i + 1, name }));

describe("LeadTable", () => {
  it("anchors a shift-click range on the lead clicked, even after the rows moved", () => {
    const onPick = vi.fn();
    const props = { picked: new Set<number>(), onPick, cursorId: null, onOpen: vi.fn(), openId: null };
    const view = render(<LeadTable leads={[a, b, c, d]} {...props} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Select Alpha" }));
    expect(onPick).toHaveBeenLastCalledWith(new Set([1]));

    // A re-sort (or a live refetch) puts Alpha last.
    view.rerender(<LeadTable leads={[d, c, b, a]} {...props} picked={new Set([1])} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Select Bravo" }), { shiftKey: true });
    expect(onPick).toHaveBeenLastCalledWith(new Set([1, 2]));
  });

  it("picks a single row when the anchor lead is no longer shown", () => {
    const onPick = vi.fn();
    const props = { picked: new Set<number>(), onPick, cursorId: null, onOpen: vi.fn(), openId: null };
    const view = render(<LeadTable leads={[a, b, c, d]} {...props} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Select Alpha" }));
    view.rerender(<LeadTable leads={[b, c, d]} {...props} />);
    fireEvent.click(screen.getByRole("checkbox", { name: "Select Delta" }), { shiftKey: true });
    expect(onPick).toHaveBeenLastCalledWith(new Set([4]));
  });
});
