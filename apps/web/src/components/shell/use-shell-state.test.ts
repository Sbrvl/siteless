import { renderHook } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { rememberShape } from "@/lib/run-shapes";
import { useShellState } from "./use-shell-state";

let search = "run=r1&f=rated";
const router = { push: vi.fn(), replace: vi.fn() };
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(search),
  useRouter: () => router,
}));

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

  it("adds the shape this browser drew a run as to a run link that lacks it", () => {
    rememberShape("drawn", [
      { lat: 45.5, lng: -73.7 },
      { lat: 45.5, lng: -73.5 },
      { lat: 45.6, lng: -73.6 },
    ]);
    window.history.replaceState(null, "", "/?run=drawn");
    search = "run=drawn";
    renderHook(() => useShellState());
    expect(router.replace).toHaveBeenCalledWith(
      "/?run=drawn&shape=45.50000%2C-73.70000%3B45.50000%2C-73.50000%3B45.60000%2C-73.60000",
      { scroll: false },
    );
    router.replace.mockClear();
    search = "run=plain";
    renderHook(() => useShellState());
    expect(router.replace).not.toHaveBeenCalled();
    localStorage.clear();
  });
});
