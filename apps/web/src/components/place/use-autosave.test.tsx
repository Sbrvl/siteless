import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useAutosave } from "./use-autosave";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe("useAutosave", () => {
  it("saves once typing stops, not on every key", async () => {
    const save = vi.fn(async () => true);
    const { result } = renderHook(() => useAutosave("", save));
    act(() => result.current.setText("Cal"));
    act(() => result.current.setText("Call back Monday"));
    await act(async () => vi.advanceTimersByTime(800));
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith("Call back Monday");
    expect(result.current.state).toBe("saved");
  });

  it("saves what was typed when the card closes before the delay", async () => {
    const save = vi.fn(async () => true);
    const { result, unmount } = renderHook(() => useAutosave("", save));
    act(() => result.current.setText("Owner is Marc"));
    unmount();
    expect(save).toHaveBeenCalledWith("Owner is Marc");
  });

  it("takes a new server value only when nothing typed is waiting", () => {
    const save = vi.fn(async () => true);
    const { result, rerender } = renderHook(({ saved }) => useAutosave(saved, save), {
      initialProps: { saved: "old" },
    });
    rerender({ saved: "from undo" });
    expect(result.current.text).toBe("from undo");
    act(() => result.current.setText("typing"));
    rerender({ saved: "from elsewhere" });
    expect(result.current.text).toBe("typing");
  });

  it("saves when the tab is hidden, and asks before a reload would drop unsaved text", async () => {
    const save = vi.fn(async () => true);
    const { result } = renderHook(() => useAutosave("", save));
    act(() => result.current.setText("Owner is Marc"));
    const leave = new Event("beforeunload", { cancelable: true });
    window.dispatchEvent(leave);
    expect(leave.defaultPrevented).toBe(true);
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    await act(async () => document.dispatchEvent(new Event("visibilitychange")));
    expect(save).toHaveBeenCalledWith("Owner is Marc");
    Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
  });
});
