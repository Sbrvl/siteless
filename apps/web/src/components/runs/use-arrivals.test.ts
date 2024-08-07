import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Lead } from "@/lib/api/client";
import { useArrivals } from "./use-arrivals";

const leads = (...ids: number[]) => ids.map((id) => ({ id }) as Lead);

afterEach(() => vi.useRealTimers());

describe("useArrivals", () => {
  it("ignores the leads of the first fetch", () => {
    const { result } = renderHook(() => useArrivals(leads(1, 2)));
    expect([...result.current]).toEqual([]);
  });

  it("expires every batch five seconds after it arrived, even when more leads come in meanwhile", () => {
    vi.useFakeTimers();
    const { result, rerender } = renderHook(({ list }) => useArrivals(list), {
      initialProps: { list: leads(1) },
    });
    rerender({ list: leads(1, 2) });
    expect([...result.current]).toEqual([2]);
    act(() => vi.advanceTimersByTime(2000));
    rerender({ list: leads(1, 2, 3) });
    // A refetch with nothing new, like the optimistic write of a status change.
    rerender({ list: leads(1, 2, 3) });
    expect([...result.current]).toEqual([2, 3]);
    act(() => vi.advanceTimersByTime(3000));
    expect([...result.current]).toEqual([3]);
    act(() => vi.advanceTimersByTime(2000));
    expect([...result.current]).toEqual([]);
  });
});
