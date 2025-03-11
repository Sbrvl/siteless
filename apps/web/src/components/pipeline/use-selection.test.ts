import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { BoardFilters } from "@/lib/api/pipeline";
import { makePlace } from "@/test/place";
import { useSelection } from "./use-selection";

const leads: BoardFilters = { presence: "lead", listId: null, q: "" };

describe("useSelection", () => {
  it("toggles cards and drops the selection when the filters change", () => {
    const { result, rerender } = renderHook(({ filters }) => useSelection(filters), {
      initialProps: { filters: leads },
    });
    act(() => result.current.toggle(makePlace({ id: 1 })));
    act(() => result.current.toggle(makePlace({ id: 2 })));
    act(() => result.current.toggle(makePlace({ id: 2 })));
    expect([...result.current.selected]).toEqual([1]);

    rerender({ filters: { ...leads } });
    expect([...result.current.selected]).toEqual([1]);

    rerender({ filters: { ...leads, q: "gagnon" } });
    expect(result.current.selected.size).toBe(0);
  });
});
