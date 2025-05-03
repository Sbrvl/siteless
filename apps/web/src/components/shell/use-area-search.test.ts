import { act, renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Bbox } from "@/lib/shell-url";
import { planCircle, useAreaSearch } from "./use-area-search";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));

beforeEach(() => push.mockClear());

const montreal: Bbox = [-73.8, 45.4, -73.4, 45.6];
const viewOf = (bbox: Bbox | null) => ({ view: { current: bbox }, onMoveEnd: vi.fn() });

describe("useAreaSearch", () => {
  it("shows Search this area once the user moves away from the search, until a new search", () => {
    const viewport = { view: { current: montreal }, onMoveEnd: vi.fn() };
    const { result, rerender } = renderHook(({ key }) => useAreaSearch(key, viewport), {
      initialProps: { key: "plan:plumber|Montreal|" },
    });
    act(() => result.current.onMoveEnd(montreal, false));
    expect(result.current.moved).toBe(false);
    act(() => result.current.onMoveEnd(montreal, true));
    expect(viewport.onMoveEnd).toHaveBeenCalledWith(montreal, true);
    expect(result.current.moved).toBe(true);
    rerender({ key: "plan:plumber|45.5,-73.6,11.1|" });
    expect(result.current.moved).toBe(false);
  });

  it("plans the trade in the circle that fits the visible map", () => {
    const { result } = renderHook(() => useAreaSearch("explore", viewOf(montreal)));
    act(() => result.current.searchHere("plumber"));
    expect(push).toHaveBeenCalledWith("/?niche=plumber&area=45.50000%2C-73.60000%2C11.1");
  });

  it("caps a wide view at the 50 km circle in its middle", () => {
    const { result } = renderHook(() => useAreaSearch("explore", viewOf([-80, 40, -60, 50])));
    act(() => result.current.searchHere("plumber"));
    expect(push).toHaveBeenCalledWith(expect.stringContaining("%2C50.0"));
  });

  it("plans a drawn circle or shape for the trade it was drawn for", () => {
    const { result } = renderHook(() => useAreaSearch("explore", viewOf(null)));
    act(() => result.current.draw("shape", "roofers"));
    expect(result.current.drawing).toBe("shape");
    const shape = [
      { lat: 45.5, lng: -73.7 },
      { lat: 45.5, lng: -73.5 },
      { lat: 45.6, lng: -73.6 },
    ];
    act(() => result.current.onDrawn({ lat: 45.55, lng: -73.6, radius_km: 8.04, shape }));
    expect(result.current.drawing).toBeNull();
    expect(push).toHaveBeenCalledWith(
      expect.stringMatching(/^\/\?niche=roofers&area=45.55000%2C-73.60000%2C8.0&shape=/),
    );
  });

  it("cancels drawing without planning", () => {
    const { result } = renderHook(() => useAreaSearch("explore", viewOf(null)));
    act(() => result.current.draw("circle", "roofers"));
    act(() => result.current.onDrawCancel());
    expect(result.current.drawing).toBeNull();
    expect(push).not.toHaveBeenCalled();
  });
});

describe("planCircle", () => {
  it("keeps a drawn circle within what an area plan takes", () => {
    expect(planCircle({ lat: 1, lng: 2, radius_km: 0.23 })).toEqual({ lat: 1, lng: 2, radius_km: 0.5 });
    expect(planCircle({ lat: 1, lng: 2, radius_km: 7.26 }).radius_km).toBe(7.3);
  });
});
