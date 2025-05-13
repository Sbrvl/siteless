import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useShellState } from "./use-shell-state";

let search = "run=r1&f=rated";
vi.mock("next/navigation", () => ({ useSearchParams: () => new URLSearchParams(search) }));

describe("useShellState", () => {
  it("keeps the same state object while the URL is the same, so memos downstream hold", () => {
    const { result, rerender } = renderHook(() => useShellState());
    const first = result.current;
    rerender();
    expect(result.current).toBe(first);
    search = "run=r1&f=phone";
    rerender();
    expect(result.current).not.toBe(first);
    expect(result.current.pills.phone).toBe(true);
  });
});
