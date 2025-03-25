import { describe, expect, it, vi } from "vitest";
import { shortcutHandler } from "./shortcut-handler";

function setup(target: number | null, pickedIds: number[] = []) {
  const targets = {
    target,
    cardOpen: false,
    pickedIds,
    step: vi.fn(),
    open: vi.fn(() => true),
    mark: vi.fn(),
    save: vi.fn(),
    select: vi.fn(),
    exportNow: vi.fn(),
    go: vi.fn(),
  };
  return { targets, act: shortcutHandler(targets) };
}

describe("shortcutHandler", () => {
  it("sets the stage of the selected places before the highlighted one", () => {
    const { targets, act } = setup(4, [7, 8]);
    expect(act({ type: "status", status: "contacted" })).toBe(true);
    expect(targets.mark).toHaveBeenCalledWith([7, 8], "contacted");
  });

  it("acts on the highlighted place when nothing is selected, and passes when there is none", () => {
    const one = setup(4);
    one.act({ type: "save" });
    expect(one.targets.save).toHaveBeenCalledWith([4]);
    const none = setup(null);
    expect(none.act({ type: "status", status: "won" })).toBe(false);
    expect(none.targets.mark).not.toHaveBeenCalled();
  });

  it("does not take f without an open card", () => {
    expect(setup(4).act({ type: "followUp" })).toBe(false);
  });

  it("exports the selection only, and does nothing with nothing selected", () => {
    const none = setup(4);
    expect(none.act({ type: "export" })).toBe(false);
    expect(none.targets.exportNow).not.toHaveBeenCalled();
    const some = setup(4, [7]);
    expect(some.act({ type: "export" })).toBe(true);
    expect(some.targets.exportNow).toHaveBeenCalledWith([7]);
  });
});
