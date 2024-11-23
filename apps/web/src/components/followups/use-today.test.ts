import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useToday } from "./use-today";

afterEach(() => vi.useRealTimers());

describe("useToday", () => {
  it("rolls over at local midnight while the tab stays open", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 19, 23, 59, 30));
    const { result } = renderHook(() => useToday());
    expect(result.current).toBe("2026-12-19");
    act(() => void vi.advanceTimersByTime(60_000));
    expect(result.current).toBe("2026-12-20");
  });

  it("catches up when a sleeping tab becomes visible again", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date(2026, 11, 19, 12, 0));
    const { result } = renderHook(() => useToday());
    // A laptop asleep over midnight: the clock jumps, the timer has not fired yet.
    vi.setSystemTime(new Date(2026, 11, 21, 8, 0));
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    expect(result.current).toBe("2026-12-21");
  });
});
