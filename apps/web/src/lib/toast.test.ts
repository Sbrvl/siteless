import { afterEach, describe, expect, it, vi } from "vitest";
import { dismissToast, runToastAction, showToast } from "./toast";

afterEach(dismissToast);

describe("runToastAction (⌘Z)", () => {
  it("runs an Undo", () => {
    const run = vi.fn();
    showToast({ message: "Moved", action: { label: "Undo", run } });
    expect(runToastAction()).toBe(true);
    expect(run).toHaveBeenCalledOnce();
  });

  it("never runs any other action, such as Retry after a failure", () => {
    const run = vi.fn();
    showToast({ message: "Could not move", action: { label: "Retry", run } });
    expect(runToastAction()).toBe(false);
    expect(run).not.toHaveBeenCalled();
  });
});
